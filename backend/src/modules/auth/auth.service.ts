import {
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  OtpService,
  OTP_RESEND_COOLDOWN_SECONDS,
  type ConsumeOtpFailure,
  type IssueOtpFailure,
  type IssueOtpSuccess,
} from './otp.service';
import {
  computePasswordVersion,
  getResetTokenSecret,
} from '../../common/utils/env.util';
import { RegisterDto } from './dto/register.dto';
import { RegisterProDto } from './dto/register-pro.dto';
import { LoginDto } from './dto/login.dto';
import {
  GoogleAuthDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdateProfileDto,
  ChangePasswordDto,
  VerifyEmailDto,
  ResendVerificationDto,
} from './dto/auth-extra.dto';
import {
  looksLikePhoneNumber,
  normalizeAlgerianPhone,
  tryNormalizeAlgerianPhone,
} from '../../common/utils/phone.util';
import {
  PaymentGateway,
  TransactionType,
  UserRole,
  VerificationPurpose,
} from '@prisma/client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESET_TOKEN_AUDIENCE = 'eqdili-pwd-reset';
const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'If an account exists, a password reset code has been dispatched.';
const GENERIC_RESEND_MESSAGE =
  'If an unverified account exists for this email, a verification code has been sent.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private googleClient: OAuth2Client;

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private notificationsService: NotificationsService,
    private otpService: OtpService,
  ) {
    this.googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }

  async register(dto: RegisterDto) {
    const phoneNumber = dto.phoneNumber
      ? normalizeAlgerianPhone(dto.phoneNumber)
      : null;
    const normalizedEmail = dto.email ? dto.email.toLowerCase().trim() : null;

    if (!normalizedEmail && !phoneNumber) {
      throw new BadRequestException('At least email or phone number is required');
    }

    if (normalizedEmail) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (existingEmail) {
        throw new ConflictException('Email address is already registered');
      }
    }

    if (phoneNumber) {
      const existingPhone = await this.prisma.user.findUnique({
        where: { phoneNumber },
      });
      if (existingPhone) {
        throw new ConflictException('Phone number is already registered');
      }
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    let user: any;
    try {
      // Public registration ALWAYS creates a CUSTOMER account.
      user = await this.prisma.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email: normalizedEmail,
          phoneNumber,
          passwordHash,
          role: UserRole.CUSTOMER,
          languagePref: dto.languagePref || 'fr',
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException('Email or phone number is already registered');
      }
      throw err;
    }

    const token = this.generateToken(user);
    const verificationEmailSent = normalizedEmail
      ? await this.dispatchVerificationEmail(user)
      : false;

    return {
      user: this.buildUserSummary(user),
      accessToken: token,
      verificationEmailSent,
    };
  }

  /**
   * Atomic Pro onboarding: creates User (PRO) + ProProfile + welcome bonus ledger entry
   * + services + optional coverage communes inside a single database transaction.
   */
  async registerPro(dto: RegisterProDto) {
    const phoneNumber = normalizeAlgerianPhone(dto.phoneNumber);
    const normalizedEmail = dto.email ? dto.email.toLowerCase().trim() : null;

    if (normalizedEmail) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (existingEmail) {
        throw new ConflictException('Email address is already registered');
      }
    }

    const existingPhone = await this.prisma.user.findUnique({
      where: { phoneNumber },
    });
    if (existingPhone) {
      throw new ConflictException('Phone number is already registered');
    }

    const commune = await this.prisma.commune.findUnique({
      where: { id: dto.communeId },
      include: { wilaya: true },
    });

    if (!commune || commune.wilayaCode !== dto.wilayaCode) {
      throw new BadRequestException(
        `Commune ID ${dto.communeId} does not belong to Wilaya ${dto.wilayaCode}`,
      );
    }

    if (!commune.isActive || !commune.wilaya?.isActive) {
      throw new BadRequestException('Eqdili is not yet active in this wilaya or commune');
    }

    const serviceRecords = await this.prisma.service.findMany({
      where: {
        OR: [
          { slug: { in: dto.serviceSlugs } },
          { id: { in: dto.serviceSlugs.filter((s) => UUID_REGEX.test(s)) } },
        ],
        isActive: true,
      },
    });

    if (serviceRecords.length === 0) {
      throw new BadRequestException('At least one valid active service must be selected');
    }

    let uniqueCoverageIds: number[] = [];
    if (dto.coverageCommuneIds && dto.coverageCommuneIds.length > 0) {
      uniqueCoverageIds = Array.from(
        new Set(dto.coverageCommuneIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
      );
      const activeCoverage = await this.prisma.commune.findMany({
        where: {
          id: { in: uniqueCoverageIds },
          isActive: true,
          wilaya: { isActive: true },
        },
        select: { id: true },
      });
      if (activeCoverage.length !== uniqueCoverageIds.length) {
        throw new BadRequestException(
          'One or more coverage communes are invalid or belong to an inactive wilaya',
        );
      }
    }

    const latitude = dto.latitude ?? commune.latitude;
    const longitude = dto.longitude ?? commune.longitude;
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    let created: { user: any; proProfile: any };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            fullName: dto.fullName.trim(),
            email: normalizedEmail,
            phoneNumber,
            passwordHash,
            role: UserRole.PRO,
            languagePref: dto.languagePref || 'fr',
          },
        });

        const proProfile = await tx.proProfile.create({
          data: {
            userId: user.id,
            businessName: dto.businessName.trim(),
            bio: dto.bio?.trim() || null,
            wilayaCode: dto.wilayaCode,
            communeId: dto.communeId,
            latitude,
            longitude,
            coverageRadiusKm: dto.coverageRadiusKm || 25,
            walletBalanceCredits: 100,
          },
        });

        await tx.walletTransaction.create({
          data: {
            proId: proProfile.id,
            type: TransactionType.WALLET_RECHARGE,
            creditsDelta: 100,
            amountDzd: 0,
            paymentGateway: PaymentGateway.PROMO_BONUS,
            notes: 'Welcome bonus credits',
            status: 'COMPLETED',
          },
        });

        await tx.proService.createMany({
          data: serviceRecords.map((s) => ({
            proId: proProfile.id,
            serviceId: s.id,
          })),
        });

        if (uniqueCoverageIds.length > 0) {
          await tx.proCommuneCoverage.createMany({
            data: uniqueCoverageIds.map((cId) => ({
              proId: proProfile.id,
              communeId: cId,
            })),
            skipDuplicates: true,
          });
        }

        return { user, proProfile };
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException('Email or phone number is already registered');
      }
      throw err;
    }

    const token = this.generateToken(created.user);
    const verificationEmailSent = normalizedEmail
      ? await this.dispatchVerificationEmail(created.user)
      : false;

    return {
      user: this.buildUserSummary({
        ...created.user,
        proProfile: created.proProfile,
      }),
      proProfile: created.proProfile,
      accessToken: token,
      verificationEmailSent,
    };
  }

  async login(dto: LoginDto) {
    const identifier = dto.identifier.trim();
    const isPhone = looksLikePhoneNumber(identifier);
    const normalizedPhone = isPhone ? tryNormalizeAlgerianPhone(identifier) : null;

    const orClauses: Array<Record<string, string>> = [];
    if (identifier.includes('@')) {
      orClauses.push({ email: identifier.toLowerCase().trim() });
    } else if (normalizedPhone) {
      orClauses.push({ phoneNumber: normalizedPhone });
    } else {
      orClauses.push({ email: identifier.toLowerCase().trim() });
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: orClauses,
      },
      include: {
        proProfile: true,
      },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.isActive === false) {
      throw new UnauthorizedException('User account is disabled');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const token = this.generateToken(user);

    return {
      user: this.buildUserSummary(user),
      accessToken: token,
    };
  }

  async googleAuth(dto: GoogleAuthDto) {
    if ((dto.role as string) === UserRole.ADMIN) {
      throw new ForbiddenException('Self-registration or upgrade to ADMIN via OAuth is not permitted');
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      throw new UnauthorizedException('Google OAuth is not configured on the server');
    }

    let email: string | undefined;
    let emailVerified = false;
    let name: string | undefined;
    let googleId: string | undefined;
    let picture: string | undefined;

    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.sub) throw new Error('Invalid payload');
      email = payload.email;
      emailVerified = payload.email_verified === true;
      name = payload.name;
      googleId = payload.sub;
      picture = payload.picture;
    } catch (err: any) {
      throw new UnauthorizedException(`Google authentication failed: ${err.message}`);
    }

    if (!email) {
      throw new BadRequestException('Google account does not provide an email address');
    }

    const normalizedEmail = email.toLowerCase().trim();

    // First look up by verified Google sub ID
    let user = await this.prisma.user.findFirst({
      where: { googleId },
      include: { proProfile: true },
    });

    if (!user) {
      // Only link by email when Google asserts email_verified === true (prevents pre-hijacking)
      const existingByEmail = await this.prisma.user.findFirst({
        where: { email: normalizedEmail },
        include: { proProfile: true },
      });

      if (existingByEmail) {
        if (!emailVerified) {
          throw new UnauthorizedException(
            'Google email address must be verified before linking to an existing account',
          );
        }
        user = existingByEmail;
      }
    }

    if (user) {
      if (user.isActive === false) {
        throw new UnauthorizedException('User account is disabled');
      }
      const updateData: any = {};
      if (!user.googleId) {
        updateData.googleId = googleId;
        updateData.avatarUrl = user.avatarUrl || picture;
      }
      if (emailVerified && !user.emailVerifiedAt) {
        updateData.emailVerifiedAt = new Date();
      }
      // Enforce same Customer->Pro conversion invariant as ProService
      if (user.role === UserRole.CUSTOMER && dto.role === UserRole.PRO) {
        const customerRequestsCount = await this.prisma.serviceRequest.count({
          where: { customerId: user.id },
        });
        if (customerRequestsCount > 0) {
          throw new ForbiddenException(
            'Customer accounts with existing service requests cannot convert into a Pro account.',
          );
        }
        updateData.role = UserRole.PRO;
      }
      if (Object.keys(updateData).length > 0) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: updateData,
          include: { proProfile: true },
        });
      }
    } else {
      if (!emailVerified) {
        throw new UnauthorizedException('Google email address must be verified');
      }
      user = await this.prisma.user.create({
        data: {
          fullName: name || 'Google User',
          email: normalizedEmail,
          emailVerifiedAt: new Date(),
          googleId,
          avatarUrl: picture,
          role: dto.role === 'PRO' ? UserRole.PRO : UserRole.CUSTOMER,
        },
        include: { proProfile: true },
      });
    }

    const token = this.generateToken(user);

    return {
      user: this.buildUserSummary(user),
      accessToken: token,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        languagePref: true,
        isActive: true,
      },
    });

    // Security best practice: don't reveal if user exists, is disabled, or hits rate limits
    if (!user || !user.email || user.isActive === false) {
      return { success: true, message: GENERIC_FORGOT_PASSWORD_MESSAGE };
    }

    const issued = await this.otpService.issueVerificationCode(
      user.id,
      normalizedEmail,
      VerificationPurpose.PASSWORD_RESET,
    );

    if (issued.issued) {
      const issuedOk = issued as IssueOtpSuccess;
      await this.sendPasswordResetOtpEmailSafely(
        user.id,
        normalizedEmail,
        issuedOk.code,
        user.languagePref,
        issuedOk.expiresMinutes,
      );
    } else {
      const failure = issued as IssueOtpFailure;
      this.logger.warn(
        `Skipped password reset OTP for user ${user.id}: ${failure.reason}`,
      );
    }

    return { success: true, message: GENERIC_FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const normalizedEmail = dto.email ? dto.email.toLowerCase().trim() : '';
    const trimmedCode = dto.code ? dto.code.trim() : '';
    const trimmedToken = dto.token ? dto.token.trim() : '';
    const hasOtp = Boolean(normalizedEmail && trimmedCode);
    const hasToken = Boolean(trimmedToken);

    if (!hasOtp && !hasToken) {
      throw new BadRequestException(
        'Either email and reset code, or a reset token, is required',
      );
    }

    if (hasOtp) {
      return this.resetPasswordWithOtp(normalizedEmail, trimmedCode, dto.newPassword);
    }

    return this.resetPasswordWithLegacyToken(trimmedToken, dto.newPassword);
  }

  private async resetPasswordWithOtp(
    normalizedEmail: string,
    code: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
        isActive: true,
      },
    });

    if (!user || !user.email || user.isActive === false) {
      throw new BadRequestException({
        message: 'Invalid or expired reset code',
        code: 'OTP_INVALID',
      });
    }

    // Do NOT throw inside $transaction so failed-attempt increments commit atomically
    const outcome = await this.prisma.$transaction(async (tx) => {
      const consumeResult = await this.otpService.consumeVerificationCode(
        user.id,
        normalizedEmail,
        VerificationPurpose.PASSWORD_RESET,
        code,
        tx,
      );
      if (!consumeResult.consumed) {
        return { consumeResult };
      }

      const now = new Date();
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(newPassword, salt);

      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          emailVerifiedAt: user.emailVerifiedAt ?? now,
        },
      });

      await tx.verificationCode.updateMany({
        where: {
          userId: user.id,
          purpose: VerificationPurpose.PASSWORD_RESET,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      });

      return { consumeResult };
    });

    if (!outcome.consumeResult.consumed) {
      const { reason, remainingAttempts } = outcome.consumeResult as ConsumeOtpFailure;
      if (reason === 'MAX_ATTEMPTS') {
        throw new HttpException(
          {
            message: 'Too many invalid attempts. Please request a new reset code.',
            code: 'OTP_LOCKED',
            remainingAttempts: 0,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (reason === 'EXPIRED') {
        throw new BadRequestException({
          message: 'Reset code has expired. Please request a new code.',
          code: 'OTP_EXPIRED',
        });
      }
      if (reason === 'ALREADY_CONSUMED') {
        throw new BadRequestException({
          message: 'Reset code has already been used. Please request a new code.',
          code: 'OTP_USED',
        });
      }
      if (reason === 'INVALID_CODE') {
        throw new BadRequestException({
          message: 'Invalid reset code',
          code: 'OTP_INVALID',
          remainingAttempts,
        });
      }
      throw new BadRequestException({
        message: 'Invalid or expired reset code',
        code: 'OTP_INVALID',
      });
    }

    return { success: true, message: 'Password has been successfully updated' };
  }

  private async resetPasswordWithLegacyToken(token: string, newPassword: string) {
    let payload: any;
    try {
      payload = this.jwtService.verify(token, {
        secret: getResetTokenSecret(),
        audience: RESET_TOKEN_AUDIENCE,
      });
    } catch {
      throw new BadRequestException('Reset token is invalid or has expired');
    }

    if (payload.purpose !== 'pwd_reset' || !payload.sub || !payload.phf) {
      throw new BadRequestException('Invalid token purpose');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, passwordHash: true, emailVerifiedAt: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new BadRequestException('Reset token is invalid or has expired');
    }

    if (payload.phf !== computePasswordVersion(user.passwordHash)) {
      throw new BadRequestException('Reset token has already been used or invalidated');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      },
    });

    return { success: true, message: 'Password has been successfully updated' };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    let normalizedPhone: string | undefined = undefined;

    if (dto.phoneNumber) {
      normalizedPhone = normalizeAlgerianPhone(dto.phoneNumber);

      const existing = await this.prisma.user.findFirst({
        where: {
          phoneNumber: normalizedPhone,
          id: { not: userId },
        },
      });

      if (existing) {
        throw new ConflictException('Phone number is already in use by another account');
      }
    }

    const updateData: any = {};
    if (dto.fullName !== undefined && dto.fullName.trim()) updateData.fullName = dto.fullName.trim();
    if (normalizedPhone !== undefined) updateData.phoneNumber = normalizedPhone;
    if (dto.languagePref !== undefined) updateData.languagePref = dto.languagePref;
    if (dto.avatarUrl !== undefined) updateData.avatarUrl = dto.avatarUrl;

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      include: {
        proProfile: true,
      },
    });

    return this.buildUserSummary(updatedUser);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        'This account uses Google Sign-In and has no local password. Use the password reset email flow to set one safely.',
      );
    }

    const isMatch = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new BadRequestException('Current password does not match');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.newPassword, salt);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { success: true, message: 'Password updated successfully' };
  }

  async verifyEmail(dto: VerifyEmailDto, currentUser?: { id: string } | null) {
    const isAuthenticated = Boolean(currentUser?.id);
    const providedEmail = dto.email ? dto.email.toLowerCase().trim() : null;

    let user: any;
    if (isAuthenticated) {
      user = await this.prisma.user.findUnique({
        where: { id: currentUser!.id },
        include: { proProfile: true },
      });
      if (!user || user.isActive === false) {
        throw new UnauthorizedException('User account not found or disabled');
      }
      if (!user.email) {
        throw new BadRequestException('No email address is associated with this account');
      }
      if (providedEmail && providedEmail !== user.email.toLowerCase().trim()) {
        throw new BadRequestException('Email does not match the authenticated account');
      }
    } else {
      if (!providedEmail) {
        throw new BadRequestException('Email is required to verify your account');
      }
      user = await this.prisma.user.findUnique({
        where: { email: providedEmail },
        include: { proProfile: true },
      });
      if (!user || !user.email || user.isActive === false) {
        throw new BadRequestException({
          message: 'Invalid or expired verification code',
          code: 'OTP_INVALID',
        });
      }
    }

    if (user.emailVerifiedAt) {
      if (isAuthenticated) {
        return {
          success: true,
          alreadyVerified: true,
          user: this.buildUserSummary(user),
        };
      }
      return {
        success: true,
        alreadyVerified: true,
        message: 'Email is already verified',
      };
    }

    const targetEmail = user.email.toLowerCase().trim();

    // Do NOT throw inside $transaction so failed-attempt increments commit atomically
    const outcome = await this.prisma.$transaction(async (tx) => {
      const consumeResult = await this.otpService.consumeVerificationCode(
        user.id,
        targetEmail,
        VerificationPurpose.EMAIL_VERIFICATION,
        dto.code,
        tx,
      );
      if (!consumeResult.consumed) {
        return { consumeResult, updatedUser: null };
      }
      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
        include: { proProfile: true },
      });
      return { consumeResult, updatedUser };
    });

    if (!outcome.consumeResult.consumed) {
      const { reason, remainingAttempts } = outcome.consumeResult as ConsumeOtpFailure;
      if (reason === 'MAX_ATTEMPTS') {
        throw new HttpException(
          {
            message: 'Too many invalid attempts. Please request a new verification code.',
            code: 'OTP_LOCKED',
            remainingAttempts: 0,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (reason === 'EXPIRED') {
        throw new BadRequestException({
          message: 'Verification code has expired. Please request a new code.',
          code: 'OTP_EXPIRED',
        });
      }
      if (reason === 'ALREADY_CONSUMED') {
        throw new BadRequestException({
          message: 'Verification code has already been used. Please request a new code.',
          code: 'OTP_USED',
        });
      }
      if (reason === 'INVALID_CODE') {
        throw new BadRequestException({
          message: 'Invalid verification code',
          code: 'OTP_INVALID',
          remainingAttempts,
        });
      }
      throw new BadRequestException({
        message: 'Invalid or expired verification code',
        code: 'OTP_INVALID',
      });
    }

    return {
      success: true,
      alreadyVerified: false,
      user: this.buildUserSummary(outcome.updatedUser),
    };
  }

  async resendVerification(
    dto: ResendVerificationDto,
    currentUser?: { id: string } | null,
  ) {
    const isAuthenticated = Boolean(currentUser?.id);

    if (isAuthenticated) {
      const user = await this.prisma.user.findUnique({
        where: { id: currentUser!.id },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
          languagePref: true,
          isActive: true,
        },
      });
      if (!user || user.isActive === false) {
        throw new UnauthorizedException('User account not found or disabled');
      }
      if (!user.email) {
        throw new BadRequestException('No email address is associated with this account');
      }
      if (user.emailVerifiedAt) {
        return {
          success: true,
          alreadyVerified: true,
          message: 'Email is already verified',
        };
      }

      const issued = await this.otpService.issueVerificationCode(
        user.id,
        user.email,
        VerificationPurpose.EMAIL_VERIFICATION,
      );

      if (!issued.issued) {
        const failure = issued as IssueOtpFailure;
        const message =
          failure.reason === 'DAILY_LIMIT'
            ? 'Daily verification email limit reached. Please try again later.'
            : failure.reason === 'HOURLY_LIMIT'
              ? 'Hourly verification email limit reached. Please try again later.'
              : 'Please wait before requesting another verification code.';
        throw new HttpException(
          {
            message,
            code: failure.reason,
            retryAfterSeconds: failure.retryAfterSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const issuedOk = issued as IssueOtpSuccess;
      const verificationEmailSent = await this.sendOtpEmailSafely(
        user.id,
        user.email,
        issuedOk.code,
        user.languagePref,
        issuedOk.expiresMinutes,
      );

      return {
        success: true,
        verificationEmailSent,
        expiresAt: issuedOk.expiresAt,
        retryAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        message: verificationEmailSent
          ? 'Verification code has been sent to your email address.'
          : 'Verification code was generated, but the email could not be delivered. Please try again shortly.',
      };
    }

    const normalizedEmail = dto.email ? dto.email.toLowerCase().trim() : null;
    if (!normalizedEmail) {
      throw new BadRequestException('Email is required');
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
        languagePref: true,
        isActive: true,
      },
    });

    if (!user || !user.email || user.isActive === false || user.emailVerifiedAt) {
      return {
        success: true,
        message: GENERIC_RESEND_MESSAGE,
      };
    }

    const issued = await this.otpService.issueVerificationCode(
      user.id,
      user.email,
      VerificationPurpose.EMAIL_VERIFICATION,
    );

    if (issued.issued) {
      const issuedOk = issued as IssueOtpSuccess;
      await this.sendOtpEmailSafely(
        user.id,
        user.email,
        issuedOk.code,
        user.languagePref,
        issuedOk.expiresMinutes,
      );
    }

    return {
      success: true,
      message: GENERIC_RESEND_MESSAGE,
    };
  }

  private async dispatchVerificationEmail(user: {
    id: string;
    email?: string | null;
    languagePref?: string | null;
  }): Promise<boolean> {
    if (!user.email) {
      return false;
    }
    try {
      const issued = await this.otpService.issueVerificationCode(
        user.id,
        user.email,
        VerificationPurpose.EMAIL_VERIFICATION,
      );
      if (!issued.issued) {
        const failure = issued as IssueOtpFailure;
        this.logger.warn(
          `Skipped signup verification OTP for user ${user.id}: ${failure.reason}`,
        );
        return false;
      }
      const issuedOk = issued as IssueOtpSuccess;
      return this.sendOtpEmailSafely(
        user.id,
        user.email,
        issuedOk.code,
        user.languagePref,
        issuedOk.expiresMinutes,
      );
    } catch (err: any) {
      this.logger.warn(
        `Failed to issue signup verification OTP for user ${user.id}: ${err?.message || 'Unknown error'}`,
      );
      return false;
    }
  }

  private async sendOtpEmailSafely(
    userId: string,
    email: string,
    code: string,
    languagePref: string | null | undefined,
    expiresMinutes: number,
  ): Promise<boolean> {
    try {
      const sent = await this.notificationsService.sendVerificationOtpEmail(
        email,
        code,
        languagePref || 'fr',
        expiresMinutes,
      );
      if (!sent) {
        this.logger.warn(
          `Verification OTP email delivery returned false for user ${userId}`,
        );
      }
      return Boolean(sent);
    } catch (err: any) {
      this.logger.warn(
        `Verification OTP email delivery failed for user ${userId}: ${err?.message || 'Unknown error'}`,
      );
      return false;
    }
  }

  private async sendPasswordResetOtpEmailSafely(
    userId: string,
    email: string,
    code: string,
    languagePref: string | null | undefined,
    expiresMinutes: number,
  ): Promise<boolean> {
    try {
      const sent = await this.notificationsService.sendPasswordResetOtpEmail(
        email,
        code,
        languagePref || 'fr',
        expiresMinutes,
      );
      if (!sent) {
        this.logger.warn(
          `Password reset OTP email delivery returned false for user ${userId}`,
        );
      }
      return Boolean(sent);
    } catch (err: any) {
      this.logger.warn(
        `Password reset OTP email delivery failed for user ${userId}: ${err?.message || 'Unknown error'}`,
      );
      return false;
    }
  }

  private buildUserSummary(user: {
    id: string;
    fullName: string;
    email: string | null;
    emailVerifiedAt?: Date | null;
    phoneNumber: string | null;
    role: string;
    languagePref?: string | null;
    avatarUrl?: string | null;
    proProfile?: {
      id: string;
      businessName: string;
      kycStatus: string;
      walletBalanceCredits: number;
    } | null;
  }) {
    const emailVerifiedAt = user.emailVerifiedAt ?? null;
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      emailVerified: Boolean(emailVerifiedAt),
      emailVerifiedAt,
      phoneNumber: user.phoneNumber,
      role: user.role,
      languagePref: user.languagePref ?? 'fr',
      avatarUrl: user.avatarUrl ?? null,
      proProfile: user.proProfile
        ? {
            id: user.proProfile.id,
            businessName: user.proProfile.businessName,
            kycStatus: user.proProfile.kycStatus,
            walletBalanceCredits: user.proProfile.walletBalanceCredits,
          }
        : null,
    };
  }

  private generateToken(user: {
    id: string;
    email?: string | null;
    role: string;
    passwordHash?: string | null;
  }) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      pver: computePasswordVersion(user.passwordHash),
    };
    return this.jwtService.sign(payload);
  }
}

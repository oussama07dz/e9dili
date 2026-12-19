import {
  Injectable,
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
  computePasswordVersion,
  escapeHtml,
  getPrimaryFrontendUrl,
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
} from './dto/auth-extra.dto';
import {
  looksLikePhoneNumber,
  normalizeAlgerianPhone,
  tryNormalizeAlgerianPhone,
} from '../../common/utils/phone.util';
import { PaymentGateway, TransactionType, UserRole } from '@prisma/client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESET_TOKEN_AUDIENCE = 'eqdili-pwd-reset';

@Injectable()
export class AuthService {
  private googleClient: OAuth2Client;

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private notificationsService: NotificationsService,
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

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phoneNumber: user.phoneNumber,
        role: user.role,
        languagePref: user.languagePref,
        avatarUrl: user.avatarUrl,
        proProfile: null,
      },
      accessToken: token,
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

    return {
      user: {
        id: created.user.id,
        fullName: created.user.fullName,
        email: created.user.email,
        phoneNumber: created.user.phoneNumber,
        role: created.user.role,
        languagePref: created.user.languagePref,
        avatarUrl: created.user.avatarUrl,
        proProfile: {
          id: created.proProfile.id,
          businessName: created.proProfile.businessName,
          kycStatus: created.proProfile.kycStatus,
          walletBalanceCredits: created.proProfile.walletBalanceCredits,
        },
      },
      proProfile: created.proProfile,
      accessToken: token,
    };
  }

  async login(dto: LoginDto) {
    const identifier = dto.identifier.trim();
    const isPhone = looksLikePhoneNumber(identifier);
    const normalizedPhone = isPhone ? tryNormalizeAlgerianPhone(identifier) : null;

    const orClauses: Array<Record<string, string>> = [];
    if (identifier.includes('@')) {
      orClauses.push({ email: identifier.toLowerCase() });
    } else if (normalizedPhone) {
      orClauses.push({ phoneNumber: normalizedPhone });
    } else {
      orClauses.push({ email: identifier.toLowerCase() });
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
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phoneNumber: user.phoneNumber,
        role: user.role,
        languagePref: user.languagePref,
        proProfile: user.proProfile
          ? {
              id: user.proProfile.id,
              businessName: user.proProfile.businessName,
              kycStatus: user.proProfile.kycStatus,
              walletBalanceCredits: user.proProfile.walletBalanceCredits,
            }
          : null,
      },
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

    const normalizedEmail = email.toLowerCase();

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
          googleId,
          avatarUrl: picture,
          role: dto.role === 'PRO' ? UserRole.PRO : UserRole.CUSTOMER,
        },
        include: { proProfile: true },
      });
    }

    const token = this.generateToken(user);

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phoneNumber: user.phoneNumber,
        role: user.role,
        avatarUrl: user.avatarUrl,
        proProfile: user.proProfile
          ? {
              id: user.proProfile.id,
              businessName: user.proProfile.businessName,
              kycStatus: user.proProfile.kycStatus,
              walletBalanceCredits: user.proProfile.walletBalanceCredits,
            }
          : null,
      },
      accessToken: token,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    // Security best practice: don't reveal if user exists
    if (!user || !user.email) {
      return { success: true, message: 'If an account exists, a password reset link has been dispatched.' };
    }

    // Distinct signing secret + audience + password-hash fingerprint makes tokens single-use
    const resetToken = this.jwtService.sign(
      {
        sub: user.id,
        purpose: 'pwd_reset',
        phf: computePasswordVersion(user.passwordHash),
      },
      {
        secret: getResetTokenSecret(),
        audience: RESET_TOKEN_AUDIENCE,
        expiresIn: '1h',
      },
    );

    const resetLocale = ['ar', 'fr', 'en'].includes(user.languagePref) ? user.languagePref : 'fr';
    const resetLink = `${getPrimaryFrontendUrl()}/${resetLocale}/auth/reset-password?token=${encodeURIComponent(resetToken)}`;

    await this.notificationsService.sendEmail(
      user.email,
      'Réinitialisation de votre mot de passe Eqdili',
      `<div style="font-family: sans-serif; padding: 20px;">
        <h2>Réinitialisation de mot de passe</h2>
        <p>Bonjour ${escapeHtml(user.fullName)},</p>
        <p>Vous avez demandé la réinitialisation de votre mot de passe sur Eqdili.</p>
        <p><a href="${escapeHtml(resetLink)}" style="background: #004D40; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Réinitialiser mon mot de passe</a></p>
        <p style="color: #666; font-size: 12px;">Ce lien expire dans 60 minutes.</p>
      </div>`,
    );

    return { success: true, message: 'If an account exists, a password reset link has been dispatched.' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    let payload: any;
    try {
      payload = this.jwtService.verify(dto.token, {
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
      select: { id: true, passwordHash: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new BadRequestException('Reset token is invalid or has expired');
    }

    if (payload.phf !== computePasswordVersion(user.passwordHash)) {
      throw new BadRequestException('Reset token has already been used or invalidated');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.newPassword, salt);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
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

    return {
      id: updatedUser.id,
      fullName: updatedUser.fullName,
      email: updatedUser.email,
      phoneNumber: updatedUser.phoneNumber,
      role: updatedUser.role,
      languagePref: updatedUser.languagePref,
      avatarUrl: updatedUser.avatarUrl,
      proProfile: updatedUser.proProfile
        ? {
            id: updatedUser.proProfile.id,
            businessName: updatedUser.proProfile.businessName,
            kycStatus: updatedUser.proProfile.kycStatus,
            walletBalanceCredits: updatedUser.proProfile.walletBalanceCredits,
          }
        : null,
    };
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

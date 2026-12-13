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
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import {
  GoogleAuthDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  UpdateProfileDto,
  ChangePasswordDto,
} from './dto/auth-extra.dto';
import { normalizeAlgerianPhone } from '../../common/utils/phone.util';
import { UserRole } from '@prisma/client';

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
    if (dto.role === UserRole.ADMIN) {
      throw new ForbiddenException('Self-registration as ADMIN is not permitted');
    }

    const phoneNumber = dto.phoneNumber
      ? normalizeAlgerianPhone(dto.phoneNumber)
      : null;

    if (!dto.email && !phoneNumber) {
      throw new BadRequestException('At least email or phone number is required');
    }

    // Check duplicate email
    if (dto.email) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: dto.email.toLowerCase() },
      });
      if (existingEmail) {
        throw new ConflictException('Email address is already registered');
      }
    }

    // Check duplicate phone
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

    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email: dto.email ? dto.email.toLowerCase().trim() : null,
        phoneNumber,
        passwordHash,
        role: dto.role || UserRole.CUSTOMER,
        languagePref: dto.languagePref || 'fr',
      },
    });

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

  async login(dto: LoginDto) {
    const identifier = dto.identifier.trim();
    const normalizedPhone = normalizeAlgerianPhone(identifier);

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier.toLowerCase() },
          { phoneNumber: identifier },
          { phoneNumber: normalizedPhone },
        ],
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
    if (dto.role === UserRole.ADMIN) {
      throw new ForbiddenException('Self-registration or upgrade to ADMIN via OAuth is not permitted');
    }

    let email: string | undefined;
    let name: string | undefined;
    let googleId: string | undefined;
    let picture: string | undefined;

    try {
      if (process.env.GOOGLE_CLIENT_ID) {
        const ticket = await this.googleClient.verifyIdToken({
          idToken: dto.idToken,
          audience: process.env.GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        if (!payload) throw new Error('Invalid payload');
        email = payload.email;
        name = payload.name;
        googleId = payload.sub;
        picture = payload.picture;
      } else {
        // Fallback decoder in dev/test sandbox if client id not set
        const decoded: any = this.jwtService.decode(dto.idToken);
        if (decoded && decoded.email) {
          email = decoded.email;
          name = decoded.name || 'Google User';
          googleId = decoded.sub || `google-${Date.now()}`;
          picture = decoded.picture;
        } else {
          throw new Error('Unable to decode Google token');
        }
      }
    } catch (err: any) {
      throw new UnauthorizedException(`Google authentication failed: ${err.message}`);
    }

    if (!email) {
      throw new BadRequestException('Google account does not provide an email address');
    }

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId }, { email: email.toLowerCase() }],
      },
      include: { proProfile: true },
    });

    if (user) {
      if (user.isActive === false) {
        throw new UnauthorizedException('User account is disabled');
      }
      const updateData: any = {};
      if (!user.googleId) {
        updateData.googleId = googleId;
        updateData.avatarUrl = user.avatarUrl || picture;
      }
      // If an existing customer signs in or registers as PRO, upgrade their role (never alter ADMIN)
      if (user.role === UserRole.CUSTOMER && dto.role === UserRole.PRO) {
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
      user = await this.prisma.user.create({
        data: {
          fullName: name || 'Google User',
          email: email.toLowerCase(),
          googleId,
          avatarUrl: picture,
          role: dto.role || UserRole.CUSTOMER,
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
    if (!user) {
      return { success: true, message: 'If an account exists, a password reset link has been dispatched.' };
    }

    // Generate signed reset token valid for 1 hour
    const resetToken = this.jwtService.sign(
      { sub: user.id, purpose: 'pwd_reset' },
      { expiresIn: '1h' },
    );

    const resetLink = `${process.env.FRONTEND_URL || 'http://localhost:3001'}/fr/auth/reset-password?token=${resetToken}`;

    await this.notificationsService.sendEmail(
      user.email!,
      'Réinitialisation de votre mot de passe Eqdili',
      `<div style="font-family: sans-serif; padding: 20px;">
        <h2>Réinitialisation de mot de passe</h2>
        <p>Bonjour ${user.fullName},</p>
        <p>Vous avez demandé la réinitialisation de votre mot de passe sur Eqdili.</p>
        <p><a href="${resetLink}" style="background: #004D40; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Réinitialiser mon mot de passe</a></p>
        <p style="color: #666; font-size: 12px;">Ce lien expire dans 60 minutes.</p>
      </div>`,
    );

    return { success: true, message: 'If an account exists, a password reset link has been dispatched.' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    let payload: any;
    try {
      payload = this.jwtService.verify(dto.token);
    } catch {
      throw new BadRequestException('Reset token is invalid or has expired');
    }

    if (payload.purpose !== 'pwd_reset') {
      throw new BadRequestException('Invalid token purpose');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.newPassword, salt);

    await this.prisma.user.update({
      where: { id: payload.sub },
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

    if (user.passwordHash) {
      const isMatch = await bcrypt.compare(dto.currentPassword, user.passwordHash);
      if (!isMatch) {
        throw new BadRequestException('Current password does not match');
      }
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.newPassword, salt);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { success: true, message: 'Password updated successfully' };
  }

  async findOrCreateCustomer(fullName: string, phoneNumber?: string, email?: string) {
    const normalizedPhone = phoneNumber ? normalizeAlgerianPhone(phoneNumber) : null;

    let user = null;

    if (normalizedPhone) {
      user = await this.prisma.user.findUnique({
        where: { phoneNumber: normalizedPhone },
      });
    }

    if (!user && email) {
      user = await this.prisma.user.findUnique({
        where: { email: email.toLowerCase().trim() },
      });
    }

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          fullName: fullName.trim(),
          phoneNumber: normalizedPhone,
          email: email ? email.toLowerCase().trim() : null,
          role: UserRole.CUSTOMER,
        },
      });
    }

    return user;
  }

  private generateToken(user: { id: string; email?: string | null; role: string }) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    return this.jwtService.sign(payload);
  }
}

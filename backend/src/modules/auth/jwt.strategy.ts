import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { computePasswordVersion, getJwtSecret } from '../../common/utils/env.util';
import { parseCookieHeader } from '../../common/utils/guest-cookie.util';

function extractJwtFromHeaderOrCookie(req: Request): string | null {
  const fromHeader = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
  if (fromHeader) {
    return fromHeader;
  }
  const cookieHeader = typeof req?.headers?.cookie === 'string' ? req.headers.cookie : undefined;
  const cookies = parseCookieHeader(cookieHeader);
  return cookies['eqdili_token'] || null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: extractJwtFromHeaderOrCookie,
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: { sub: string; email?: string; role: string; pver?: string }) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        fullName: true,
        email: true,
        emailVerifiedAt: true,
        phoneNumber: true,
        role: true,
        languagePref: true,
        avatarUrl: true,
        isActive: true,
        passwordHash: true,
        proProfile: {
          select: {
            id: true,
            businessName: true,
            kycStatus: true,
            walletBalanceCredits: true,
            subscriptionTier: true,
            wilayaCode: true,
            communeId: true,
            isAvailable: true,
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account not found or disabled');
    }

    if (payload.pver && payload.pver !== computePasswordVersion(user.passwordHash)) {
      throw new UnauthorizedException('Session invalidated due to password change');
    }

    const { passwordHash: _passwordHash, ...safeUser } = user;
    return {
      ...safeUser,
      emailVerified: Boolean(safeUser.emailVerifiedAt),
    };
  }
}

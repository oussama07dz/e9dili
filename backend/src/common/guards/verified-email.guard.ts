import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class VerifiedEmailGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request?.user?.id;

    if (!userId || typeof userId !== 'string') {
      throw new ForbiddenException('User authentication required');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        emailVerifiedAt: true,
      },
    });

    if (!user) {
      throw new ForbiddenException('User not found');
    }

    // Phone-only accounts have no email to verify and are unaffected by the soft-gate.
    if (!user.email) {
      return true;
    }

    if (user.emailVerifiedAt) {
      return true;
    }

    throw new ForbiddenException({
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email address before continuing.',
    });
  }
}

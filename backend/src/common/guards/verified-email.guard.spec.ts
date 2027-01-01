import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { VerifiedEmailGuard } from './verified-email.guard';

function createMockContext(user?: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('VerifiedEmailGuard', () => {
  let guard: VerifiedEmailGuard;
  let prisma: { user: { findUnique: jest.Mock } };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
      },
    };
    guard = new VerifiedEmailGuard(prisma as any);
  });

  it('fails closed when req.user is missing', async () => {
    await expect(guard.canActivate(createMockContext(undefined))).rejects.toThrow(
      ForbiddenException,
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('fails closed when req.user.id is missing', async () => {
    await expect(guard.canActivate(createMockContext({}))).rejects.toThrow(ForbiddenException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('fails closed when user is not found in database', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      guard.canActivate(createMockContext({ id: 'missing-user-id' })),
    ).rejects.toThrow(new ForbiddenException('User not found'));
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'missing-user-id' },
      select: { email: true, emailVerifiedAt: true },
    });
  });

  it('allows phone-only users (email is null)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: null,
      emailVerifiedAt: null,
    });

    await expect(guard.canActivate(createMockContext({ id: 'phone-user-id' }))).resolves.toBe(true);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'phone-user-id' },
      select: { email: true, emailVerifiedAt: true },
    });
  });

  it('allows users with a verified email', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'verified@example.com',
      emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await expect(guard.canActivate(createMockContext({ id: 'verified-user-id' }))).resolves.toBe(
      true,
    );
  });

  it('blocks users with an unverified email using EMAIL_NOT_VERIFIED payload', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'unverified@example.com',
      emailVerifiedAt: null,
    });

    await expect(
      guard.canActivate(createMockContext({ id: 'unverified-user-id' })),
    ).rejects.toThrow(ForbiddenException);

    try {
      await guard.canActivate(createMockContext({ id: 'unverified-user-id' }));
      fail('Expected ForbiddenException to be thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getStatus()).toBe(403);
      expect((err as ForbiddenException).getResponse()).toEqual({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before continuing.',
      });
    }
  });

  it('always queries PostgreSQL live rather than trusting JWT user properties', async () => {
    // Even if req.user claims email is null or verified, the guard reads live state from DB.
    prisma.user.findUnique.mockResolvedValue({
      email: 'stale@example.com',
      emailVerifiedAt: null,
    });

    await expect(
      guard.canActivate(
        createMockContext({
          id: 'stale-jwt-user-id',
          email: null,
          emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        }),
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'stale-jwt-user-id' },
      select: { email: true, emailVerifiedAt: true },
    });
  });
});

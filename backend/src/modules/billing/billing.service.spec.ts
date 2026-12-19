import { Test, TestingModule } from '@nestjs/testing';
import { BillingService } from './billing.service';
import { PrismaService } from '../../database/prisma.service';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as crypto from 'crypto';

describe('BillingService Unit Tests', () => {
  let service: BillingService;
  let prisma: any;
  const testSecret = 'test_secret_for_webhook_signature_123';
  const origEnv = {
    NODE_ENV: process.env.NODE_ENV,
    VERCEL: process.env.VERCEL,
    CHARGILY_API_SECRET: process.env.CHARGILY_API_SECRET,
    CHARGILY_WEBHOOK_SECRET: process.env.CHARGILY_WEBHOOK_SECRET,
  };

  beforeEach(async () => {
    delete process.env.VERCEL;
    process.env.NODE_ENV = 'test';
    process.env.CHARGILY_API_SECRET = testSecret;
    process.env.CHARGILY_WEBHOOK_SECRET = testSecret;

    prisma = {
      proProfile: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      walletTransaction: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<BillingService>(BillingService);
  });

  afterAll(() => {
    for (const [k, v] of Object.entries(origEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  const signPayload = (payload: string) =>
    crypto.createHmac('sha256', testSecret).update(payload).digest('hex');

  it('should list all 3 standard Algerian pro credit recharge packs', () => {
    const packs = service.getCreditPacks();
    expect(packs).toHaveLength(3);
    expect(packs[0].id).toBe('starter_50');
    expect(packs[0].credits).toBe(50);
    expect(packs[0].priceDzd).toBe(750);
    expect(packs[1].id).toBe('standard_120');
    expect(packs[2].id).toBe('master_300');
  });

  it('should reject getWallet when user has no proProfile', async () => {
    prisma.proProfile.findUnique.mockResolvedValue(null);
    await expect(service.getWallet('no-pro-user')).rejects.toThrow(ForbiddenException);
  });

  it('should record PENDING WalletTransaction in sandbox checkout and include locale prefix', async () => {
    process.env.CHARGILY_API_SECRET = 'test_sk_sandbox_dummy';
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-1',
      userId: 'user-1',
      user: { id: 'user-1' },
    });
    prisma.walletTransaction.create.mockResolvedValue({ id: 'tx-mock-1' });

    const res = await service.createRechargeCheckout('user-1', {
      packId: 'standard_120',
      paymentMethod: 'edahabia',
      lang: 'ar',
    });

    expect(res.checkoutUrl).toContain('/ar/pro/wallet');
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          proId: 'pro-1',
          creditsDelta: 120,
          amountDzd: 1500,
          status: 'PENDING',
        }),
      }),
    );
  });

  it('should block sandbox checkout confirmation in production', async () => {
    process.env.NODE_ENV = 'production';
    await expect(
      service.confirmSandboxCheckout('user-1', 'mock_chk_123'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject Chargily webhook if HMAC SHA-256 signature mismatches', async () => {
    const payload = JSON.stringify({ type: 'checkout.paid', data: {} });
    await expect(
      service.handleChargilyWebhook(payload, 'invalid_tampered_signature_hex'),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject webhook for unknown checkout ID even with tampered metadata', async () => {
    const payload = JSON.stringify({
      type: 'checkout.paid',
      data: {
        id: 'chk_unknown_999',
        status: 'paid',
        amount: 750,
        currency: 'dzd',
        metadata: { proId: 'attacker-pro', creditsToAdd: 999999, amountDzd: 1 },
      },
    });
    prisma.walletTransaction.findUnique.mockResolvedValue(null);

    await expect(
      service.handleChargilyWebhook(payload, signPayload(payload)),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.proProfile.update).not.toHaveBeenCalled();
  });

  it('should reject webhook when checkout status or currency is missing', async () => {
    const missingStatus = JSON.stringify({
      type: 'checkout.paid',
      data: { id: 'chk_123', amount: 1500, currency: 'dzd' },
    });
    await expect(
      service.handleChargilyWebhook(missingStatus, signPayload(missingStatus)),
    ).rejects.toThrow(BadRequestException);

    const missingCurrency = JSON.stringify({
      type: 'checkout.paid',
      data: { id: 'chk_123', status: 'paid', amount: 1500 },
    });
    await expect(
      service.handleChargilyWebhook(missingCurrency, signPayload(missingCurrency)),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.proProfile.update).not.toHaveBeenCalled();
  });

  it('should reject webhook when paid amount mismatches server-recorded pack price', async () => {
    const payload = JSON.stringify({
      type: 'checkout.paid',
      data: { id: 'chk_123', status: 'paid', amount: 100, currency: 'dzd' },
    });
    prisma.walletTransaction.findUnique.mockResolvedValue({
      id: 'tx-1',
      proId: 'pro-1',
      amountDzd: 1500,
      creditsDelta: 120,
      status: 'PENDING',
    });

    await expect(
      service.handleChargilyWebhook(payload, signPayload(payload)),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.proProfile.update).not.toHaveBeenCalled();
  });

  it('should credit server-recorded creditsDelta and ignore tampered metadata creditsToAdd', async () => {
    const payload = JSON.stringify({
      type: 'checkout.paid',
      data: {
        id: 'chk_legit_1',
        status: 'paid',
        amount: 1500,
        currency: 'dzd',
        metadata: { proId: 'attacker-pro', creditsToAdd: 999999 },
      },
    });
    prisma.walletTransaction.findUnique.mockResolvedValue({
      id: 'tx-legit-1',
      proId: 'pro-real-1',
      amountDzd: 1500,
      creditsDelta: 120,
      status: 'PENDING',
    });
    prisma.walletTransaction.updateMany.mockResolvedValue({ count: 1 });
    prisma.proProfile.update.mockResolvedValue({});

    const res: any = await service.handleChargilyWebhook(payload, signPayload(payload));
    expect(res.credited).toBe(120);
    expect(prisma.proProfile.update).toHaveBeenCalledWith({
      where: { id: 'pro-real-1' },
      data: { walletBalanceCredits: { increment: 120 } },
    });
  });

  it('should handle already-completed checkout idempotently', async () => {
    const payload = JSON.stringify({
      type: 'checkout.paid',
      data: { id: 'chk_test_123456', status: 'paid', amount: 750, currency: 'dzd' },
    });
    prisma.walletTransaction.findUnique.mockResolvedValue({
      id: 'tx-existing',
      status: 'COMPLETED',
    });

    const result: any = await service.handleChargilyWebhook(payload, signPayload(payload));
    expect(result.received).toBe(true);
    expect(result.message).toContain('Already processed (idempotent)');
    expect(prisma.proProfile.update).not.toHaveBeenCalled();
  });

  it('should require owned private document URL on BaridiMob slip upload', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({ id: 'pro-uuid-1' });
    await expect(
      service.uploadBaridimobSlip('user-pro-1', {
        packId: 'standard_120',
        amountDzd: 1500,
        proofImageUrl: '/api/v1/uploads/documents/other-user/slip.jpg',
      }),
    ).rejects.toThrow(BadRequestException);

    prisma.walletTransaction.create.mockImplementation(async ({ data }: any) => ({
      id: 'tx-baridi-1',
      ...data,
    }));
    const res = await service.uploadBaridimobSlip('user-pro-1', {
      packId: 'standard_120',
      amountDzd: 1500,
      proofImageUrl: '/api/v1/uploads/documents/user-pro-1/slip.jpg',
      notes: 'Réf: TRX-991',
    });

    expect(res.pendingCredits).toBe(120);
    expect(res.proofImageUrl).toContain('?exp=');
  });
});

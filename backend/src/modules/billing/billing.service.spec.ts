import { Test, TestingModule } from '@nestjs/testing';
import { BillingService } from './billing.service';
import { PrismaService } from '../../database/prisma.service';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import * as crypto from 'crypto';

describe('BillingService Unit Tests', () => {
  let service: BillingService;
  let prisma: any;
  const testSecret = 'test_secret_for_webhook_signature_123';

  beforeEach(async () => {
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

  it('should list all 3 standard Algerian pro credit recharge packs', () => {
    const packs = service.getCreditPacks();
    expect(packs).toHaveLength(3);
    expect(packs[0].id).toBe('starter_50');
    expect(packs[0].credits).toBe(50);
    expect(packs[0].priceDzd).toBe(750);

    expect(packs[1].id).toBe('standard_120');
    expect(packs[1].credits).toBe(120);

    expect(packs[2].id).toBe('master_300');
    expect(packs[2].credits).toBe(300);
  });

  it('should reject getWallet when user has no proProfile instead of returning fake 100 credits', async () => {
    prisma.proProfile.findUnique.mockResolvedValue(null);
    await expect(service.getWallet('no-pro-user')).rejects.toThrow(ForbiddenException);
  });

  it('should include locale prefix in sandbox checkoutUrl', async () => {
    process.env.CHARGILY_API_SECRET = 'test_sk_sandbox_dummy';
    prisma.proProfile.findUnique.mockResolvedValue({
      id: 'pro-1',
      userId: 'user-1',
      user: { id: 'user-1' },
    });

    const res = await service.createRechargeCheckout('user-1', {
      packId: 'standard_120',
      paymentMethod: 'edahabia',
      lang: 'ar',
    });

    expect(res.checkoutUrl).toContain('/ar/pro/wallet');
    expect(res.paymentMethod).toBe('edahabia');
  });

  it('should reject Chargily webhook if HMAC SHA-256 signature mismatches', async () => {
    const payload = JSON.stringify({ event: 'checkout.paid', data: {} });
    const invalidSignature = 'invalid_tampered_signature_hex';

    await expect(
      service.handleChargilyWebhook(payload, invalidSignature),
    ).rejects.toThrow(BadRequestException);
  });

  it('should accept valid Chargily webhook and perform atomic idempotency check', async () => {
    const payload = JSON.stringify({
      type: 'checkout.paid',
      data: {
        id: 'chk_test_123456',
        metadata: {
          proId: 'pro-uuid-1',
          creditsToAdd: 50,
          amountDzd: 750,
        },
      },
    });

    const validSignature = crypto
      .createHmac('sha256', testSecret)
      .update(payload)
      .digest('hex');

    // Simulate already processed checkout
    prisma.walletTransaction.findUnique.mockResolvedValue({
      id: 'tx-existing',
      status: 'COMPLETED',
    });

    const result: any = await service.handleChargilyWebhook(payload, validSignature);
    expect(result.received).toBe(true);
    expect(result.message).toContain('Already processed (idempotent)');
    expect(prisma.proProfile.update).not.toHaveBeenCalled();
  });

  it('should credit full pack credits (120 / 300) and persist notes on BaridiMob slip upload', async () => {
    prisma.proProfile.findUnique.mockResolvedValue({ id: 'pro-uuid-1' });
    prisma.walletTransaction.create.mockImplementation(async ({ data }: any) => ({
      id: 'tx-baridi-1',
      ...data,
    }));

    const res = await service.uploadBaridimobSlip('user-pro-1', {
      packId: 'standard_120',
      amountDzd: 1500,
      proofImageUrl: '/uploads/documents/slip.jpg',
      notes: 'Réf: TRX-991',
    });

    expect(res.pendingCredits).toBe(120);
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          creditsDelta: 120,
          notes: 'Réf: TRX-991',
        }),
      }),
    );
  });
});

import { Test, TestingModule } from '@nestjs/testing';
import { BillingService } from './billing.service';
import { PrismaService } from '../../database/prisma.service';
import { BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';

describe('BillingService Unit Tests', () => {
  let service: BillingService;
  let prisma: Partial<PrismaService>;
  const testSecret = 'test_secret_for_webhook_signature_123';

  beforeEach(async () => {
    process.env.CHARGILY_API_SECRET = testSecret;
    process.env.CHARGILY_WEBHOOK_SECRET = testSecret;

    prisma = {
      proProfile: {
        findUnique: jest.fn(),
        update: jest.fn(),
      } as any,
      walletTransaction: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      } as any,
      $transaction: jest.fn(),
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

  it('should reject Chargily webhook if HMAC SHA-256 signature mismatches', async () => {
    const payload = JSON.stringify({ event: 'checkout.paid', data: {} });
    const invalidSignature = 'invalid_tampered_signature_hex';

    await expect(
      service.handleChargilyWebhook(payload, invalidSignature),
    ).rejects.toThrow(BadRequestException);
  });

  it('should accept valid Chargily webhook and perform idempotency check', async () => {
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
    (prisma.walletTransaction!.findFirst as jest.Mock).mockResolvedValue({
      id: 'tx-existing',
      status: 'COMPLETED',
    });

    const result = await service.handleChargilyWebhook(payload, validSignature);
    expect(result.received).toBe(true);
    expect(result.message).toContain('Already processed (idempotent)');
  });
});

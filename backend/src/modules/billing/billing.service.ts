import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RechargePackDto } from './dto/recharge-pack.dto';
import { BaridimobSlipDto } from './dto/baridimob-slip.dto';
import { PaymentGateway, TransactionType } from '@prisma/client';
import * as crypto from 'crypto';

export interface CreditPack {
  id: string;
  credits: number;
  priceDzd: number;
  nameFr: string;
  nameAr: string;
}

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: 'starter_50',
    credits: 50,
    priceDzd: 750,
    nameFr: 'Pack Découverte (50 Crédits)',
    nameAr: 'باقة التجربة (50 نقطة)',
  },
  {
    id: 'standard_120',
    credits: 120,
    priceDzd: 1500,
    nameFr: 'Pack Artisan Pro (120 Crédits)',
    nameAr: 'باقة الحرفي المحترف (120 نقطة)',
  },
  {
    id: 'master_300',
    credits: 300,
    priceDzd: 3000,
    nameFr: 'Pack Maître Artisan (300 Crédits)',
    nameAr: 'باقة المعلم (300 نقطة)',
  },
];

@Injectable()
export class BillingService {
  constructor(private prisma: PrismaService) {}

  getCreditPacks() {
    return CREDIT_PACKS;
  }

  async getWallet(proUserId: string) {
    const pro = await this.prisma.proProfile.findUnique({
      where: { userId: proUserId },
      include: {
        walletTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!pro) {
      return {
        proId: null,
        businessName: '',
        walletBalanceCredits: 100,
        subscriptionTier: 'FREE',
        subscriptionExpiresAt: null,
        transactions: [],
      };
    }

    return {
      proId: pro.id,
      businessName: pro.businessName,
      walletBalanceCredits: pro.walletBalanceCredits,
      subscriptionTier: pro.subscriptionTier,
      subscriptionExpiresAt: pro.subscriptionExpiresAt,
      transactions: pro.walletTransactions,
    };
  }

  /**
   * Generates a Chargily Pay v2 Checkout session for Edahabia / CIB payment.
   */
  async createRechargeCheckout(proUserId: string, dto: RechargePackDto) {
    const pro = await this.prisma.proProfile.findUnique({
      where: { userId: proUserId },
      include: { user: true },
    });

    if (!pro) {
      throw new ForbiddenException('Only registered artisans can recharge credit wallets');
    }

    const pack = CREDIT_PACKS.find((p) => p.id === dto.packId);
    if (!pack) {
      throw new BadRequestException(`Credit pack '${dto.packId}' not found`);
    }

    const apiUrl = process.env.CHARGILY_API_URL || 'https://pay.chargily.net/test/api/v2';
    const apiKey = process.env.CHARGILY_API_SECRET;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';

    // If sandbox / test mock mode (e.g. dummy key or local sandbox test)
    if (!apiKey || apiKey.startsWith('test_sk_sandbox')) {
      const mockCheckoutId = `mock_chk_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      return {
        checkoutId: mockCheckoutId,
        checkoutUrl: `${frontendUrl}/pro/wallet?checkout_id=${mockCheckoutId}&status=sandbox_ready`,
        amountDzd: pack.priceDzd,
        creditsToAdd: pack.credits,
        paymentMethod: dto.paymentMethod,
        isSandbox: true,
      };
    }

    try {
      const response = await fetch(`${apiUrl}/checkouts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: pack.priceDzd,
          currency: 'dzd',
          payment_method: dto.paymentMethod,
          success_url: `${frontendUrl}/pro/wallet?status=success`,
          failure_url: `${frontendUrl}/pro/wallet?status=failed`,
          customer_id: pro.userId,
          metadata: {
            proId: pro.id,
            creditsToAdd: pack.credits,
            amountDzd: pack.priceDzd,
            packId: pack.id,
          },
        }),
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new BadRequestException(`Chargily API error: ${errorData}`);
      }

      const checkoutData = await response.json();
      return {
        checkoutId: checkoutData.id,
        checkoutUrl: checkoutData.checkout_url,
        amountDzd: pack.priceDzd,
        creditsToAdd: pack.credits,
        paymentMethod: dto.paymentMethod,
      };
    } catch (err: any) {
      throw new BadRequestException(`Failed to initialize Chargily checkout: ${err.message}`);
    }
  }

  /**
   * Listens for Chargily Pay v2 webhooks with HMAC SHA-256 signature verification.
   * Invariant: Idempotent - Never credits the wallet twice for the same chargily_checkout_id.
   */
  async handleChargilyWebhook(rawBody: Buffer | string, signature: string) {
    const secret = process.env.CHARGILY_API_SECRET || process.env.CHARGILY_WEBHOOK_SECRET;

    if (!secret) {
      throw new BadRequestException('Chargily secret key not configured');
    }

    const payloadString = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;

    // Verify HMAC SHA-256 Signature
    const computedSignature = crypto
      .createHmac('sha256', secret)
      .update(payloadString)
      .digest('hex');

    if (computedSignature !== signature) {
      throw new BadRequestException('Signature mismatch: Unauthorized webhook call');
    }

    const event = JSON.parse(payloadString);

    if (event.type === 'checkout.paid') {
      const checkout = event.data;
      const { proId, creditsToAdd, amountDzd } = checkout.metadata || {};

      if (!proId || !creditsToAdd) {
        throw new BadRequestException('Invalid webhook metadata: missing proId or creditsToAdd');
      }

      // IDEMPOTENCY CHECK: Ensure checkout has not already been credited
      const existingTransaction = await this.prisma.walletTransaction.findFirst({
        where: {
          chargilyCheckoutId: checkout.id,
          status: 'COMPLETED',
        },
      });

      if (existingTransaction) {
        return { received: true, message: 'Already processed (idempotent)' };
      }

      const gateway =
        checkout.payment_method === 'cib'
          ? PaymentGateway.CHARGILY_CIB
          : PaymentGateway.CHARGILY_EDAHABIA;

      // ATOMIC TRANSACTION: Increment wallet balance + create ledger audit record
      await this.prisma.$transaction([
        this.prisma.proProfile.update({
          where: { id: proId },
          data: {
            walletBalanceCredits: { increment: Number(creditsToAdd) },
          },
        }),
        this.prisma.walletTransaction.create({
          data: {
            proId,
            type: TransactionType.WALLET_RECHARGE,
            creditsDelta: Number(creditsToAdd),
            amountDzd: Number(amountDzd || 0),
            paymentGateway: gateway,
            chargilyCheckoutId: checkout.id,
            status: 'COMPLETED',
          },
        }),
      ]);

      return { received: true, credited: Number(creditsToAdd) };
    }

    return { received: true, event: event.type };
  }

  /**
   * Manual offline BaridiMob / CCP slip upload workflow for unbanked artisans.
   */
  async uploadBaridimobSlip(proUserId: string, dto: BaridimobSlipDto) {
    const pro = await this.prisma.proProfile.findUnique({
      where: { userId: proUserId },
    });

    if (!pro) {
      throw new ForbiddenException('Pro profile not found');
    }

    // Rough conversion: 1 credit ~= 15 DZD (e.g. 1500 DZD = 100 credits)
    const estimatedCredits = Math.floor(dto.amountDzd / 15);

    const transaction = await this.prisma.walletTransaction.create({
      data: {
        proId: pro.id,
        type: TransactionType.WALLET_RECHARGE,
        creditsDelta: estimatedCredits,
        amountDzd: dto.amountDzd,
        paymentGateway: PaymentGateway.BARIDIMOB_OFFLINE,
        proofImageUrl: dto.proofImageUrl,
        status: 'PENDING', // Awaiting admin approval in Admin portal
      },
    });

    return {
      success: true,
      message: 'Reçu BaridiMob soumis avec succès. Les crédits seront ajoutés après validation administrative.',
      transactionId: transaction.id,
      amountDzd: transaction.amountDzd,
      pendingCredits: estimatedCredits,
      status: transaction.status,
    };
  }
}

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RechargePackDto } from './dto/recharge-pack.dto';
import { BaridimobSlipDto } from './dto/baridimob-slip.dto';
import { assertDocumentOwnedBy, signPrivateDocumentUrl } from '../uploads/uploads.service';
import { getPrimaryFrontendUrl, isProductionRuntime } from '../../common/utils/env.util';
import { PaymentGateway, TransactionType } from '@prisma/client';
import * as crypto from 'crypto';

export interface CreditPack {
  readonly id: string;
  readonly credits: number;
  readonly priceDzd: number;
  readonly nameFr: string;
  readonly nameAr: string;
}

export const CREDIT_PACKS: readonly CreditPack[] = [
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
] as const;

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
      throw new ForbiddenException('Only registered artisans have a credit wallet');
    }

    return {
      proId: pro.id,
      businessName: pro.businessName,
      walletBalanceCredits: pro.walletBalanceCredits,
      subscriptionTier: pro.subscriptionTier,
      subscriptionExpiresAt: pro.subscriptionExpiresAt,
      transactions: pro.walletTransactions.map((tx) => ({
        ...tx,
        proofImageUrl: signPrivateDocumentUrl(tx.proofImageUrl),
      })),
    };
  }

  /**
   * Generates a Chargily Pay v2 Checkout session for Edahabia / CIB payment.
   * Always records a server-side PENDING WalletTransaction keyed by chargilyCheckoutId
   * so webhooks never trust client/metadata credit amounts.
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

    const gateway =
      dto.paymentMethod === 'cib'
        ? PaymentGateway.CHARGILY_CIB
        : PaymentGateway.CHARGILY_EDAHABIA;

    const apiUrl = process.env.CHARGILY_API_URL || 'https://pay.chargily.net/test/api/v2';
    const apiKey = process.env.CHARGILY_API_SECRET?.trim();
    const frontendUrl = getPrimaryFrontendUrl();
    const locale = dto.lang && ['ar', 'fr', 'en'].includes(dto.lang) ? dto.lang : 'fr';

    // Sandbox mock mode strictly disabled in production runtimes
    if (!apiKey || apiKey.startsWith('test_sk_sandbox')) {
      if (isProductionRuntime()) {
        throw new BadRequestException('Chargily payment gateway is not configured in production');
      }

      const mockCheckoutId = `mock_chk_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      await this.prisma.walletTransaction.create({
        data: {
          proId: pro.id,
          type: TransactionType.WALLET_RECHARGE,
          creditsDelta: pack.credits,
          amountDzd: pack.priceDzd,
          paymentGateway: gateway,
          chargilyCheckoutId: mockCheckoutId,
          notes: `Sandbox checkout (${pack.id})`,
          status: 'PENDING',
        },
      });

      return {
        checkoutId: mockCheckoutId,
        checkoutUrl: `${frontendUrl}/${locale}/pro/wallet?checkout_id=${encodeURIComponent(mockCheckoutId)}&status=sandbox_ready`,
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
          success_url: `${frontendUrl}/${locale}/pro/wallet?status=success`,
          failure_url: `${frontendUrl}/${locale}/pro/wallet?status=failed`,
          customer_id: pro.userId,
          metadata: {
            packId: pack.id,
            proId: pro.id,
          },
        }),
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new BadRequestException(`Chargily API error: ${errorData}`);
      }

      const checkoutData = await response.json();
      if (!checkoutData?.id || !checkoutData?.checkout_url) {
        throw new BadRequestException('Chargily returned an invalid checkout session');
      }

      await this.prisma.walletTransaction.create({
        data: {
          proId: pro.id,
          type: TransactionType.WALLET_RECHARGE,
          creditsDelta: pack.credits,
          amountDzd: pack.priceDzd,
          paymentGateway: gateway,
          chargilyCheckoutId: String(checkoutData.id),
          notes: `Chargily checkout (${pack.id})`,
          status: 'PENDING',
        },
      });

      return {
        checkoutId: checkoutData.id,
        checkoutUrl: checkoutData.checkout_url,
        amountDzd: pack.priceDzd,
        creditsToAdd: pack.credits,
        paymentMethod: dto.paymentMethod,
      };
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(`Failed to initialize Chargily checkout: ${err.message}`);
    }
  }

  /**
   * Dev-only endpoint to complete a sandbox mock checkout via the exact same atomic
   * settlement logic used by live webhooks. Forbidden in production.
   */
  async confirmSandboxCheckout(proUserId: string, checkoutId: string) {
    if (isProductionRuntime()) {
      throw new ForbiddenException('Sandbox checkout confirmation is disabled in production');
    }
    if (!checkoutId || !checkoutId.startsWith('mock_chk_')) {
      throw new BadRequestException('Invalid sandbox checkout ID');
    }

    const pro = await this.prisma.proProfile.findUnique({
      where: { userId: proUserId },
      select: { id: true },
    });
    if (!pro) {
      throw new ForbiddenException('Only registered artisans can confirm wallet checkouts');
    }

    return this.prisma.$transaction(async (tx) => {
      const pendingTx = await tx.walletTransaction.findUnique({
        where: { chargilyCheckoutId: checkoutId },
      });
      if (!pendingTx || pendingTx.proId !== pro.id) {
        throw new NotFoundException('Sandbox checkout not found for this artisan');
      }
      if (pendingTx.status === 'COMPLETED') {
        return { received: true, message: 'Already processed (idempotent)', credited: 0 };
      }

      const updated = await tx.walletTransaction.updateMany({
        where: { id: pendingTx.id, status: 'PENDING' },
        data: { status: 'COMPLETED' },
      });
      if (updated.count !== 1) {
        return { received: true, message: 'Already processed (idempotent)', credited: 0 };
      }

      await tx.proProfile.update({
        where: { id: pendingTx.proId },
        data: { walletBalanceCredits: { increment: pendingTx.creditsDelta } },
      });

      return { received: true, credited: pendingTx.creditsDelta };
    });
  }

  /**
   * Listens for Chargily Pay v2 webhooks with HMAC SHA-256 signature verification.
   * Security invariant: credits and proId come exclusively from the server-side PENDING
   * WalletTransaction created at checkout time — never from webhook metadata.
   */
  async handleChargilyWebhook(rawBody: Buffer | string, signature: string) {
    const secret =
      process.env.CHARGILY_WEBHOOK_SECRET?.trim() ||
      process.env.CHARGILY_API_SECRET?.trim();

    if (!secret) {
      throw new BadRequestException('Chargily webhook secret is not configured');
    }

    if (!signature || typeof signature !== 'string') {
      throw new BadRequestException('Missing webhook signature');
    }

    const payloadString = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;

    // Verify HMAC SHA-256 Signature in constant time
    const computedSignature = crypto
      .createHmac('sha256', secret)
      .update(payloadString)
      .digest('hex');

    const providedBuf = Buffer.from(signature.trim().toLowerCase(), 'utf8');
    const expectedBuf = Buffer.from(computedSignature.toLowerCase(), 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw new BadRequestException('Signature mismatch: Unauthorized webhook call');
    }

    let event: any;
    try {
      event = JSON.parse(payloadString);
    } catch {
      throw new BadRequestException('Invalid webhook JSON payload');
    }

    if (event.type === 'checkout.paid') {
      const checkout = event.data;
      if (!checkout?.id) {
        throw new BadRequestException('Invalid webhook payload: missing checkout id');
      }

      if (String(checkout.status || '').toLowerCase() !== 'paid') {
        throw new BadRequestException(`Checkout status is '${checkout.status}', expected 'paid'`);
      }

      if (String(checkout.currency || '').toLowerCase() !== 'dzd') {
        throw new BadRequestException(`Unsupported checkout currency '${checkout.currency}'`);
      }

      const checkoutId = String(checkout.id);

      // ATOMIC TRANSACTION against pre-recorded server-side PENDING transaction
      return this.prisma.$transaction(async (tx) => {
        const existingTransaction = await tx.walletTransaction.findUnique({
          where: { chargilyCheckoutId: checkoutId },
        });

        if (!existingTransaction) {
          throw new BadRequestException(`Unknown Chargily checkout ID '${checkoutId}'`);
        }

        if (existingTransaction.status === 'COMPLETED') {
          return { received: true, message: 'Already processed (idempotent)' };
        }

        if (existingTransaction.status !== 'PENDING') {
          throw new BadRequestException(
            `Checkout '${checkoutId}' cannot be settled from status '${existingTransaction.status}'`,
          );
        }

        // Verify the paid amount matches the server-recorded pack price
        const expectedAmount = Number(existingTransaction.amountDzd);
        const paidAmount = Number(checkout.amount);
        if (!Number.isFinite(paidAmount) || paidAmount !== expectedAmount) {
          throw new BadRequestException(
            `Paid amount (${checkout.amount}) does not match expected price (${expectedAmount})`,
          );
        }

        const updated = await tx.walletTransaction.updateMany({
          where: {
            id: existingTransaction.id,
            status: 'PENDING',
          },
          data: { status: 'COMPLETED' },
        });

        if (updated.count !== 1) {
          return { received: true, message: 'Already processed (idempotent)' };
        }

        await tx.proProfile.update({
          where: { id: existingTransaction.proId },
          data: {
            walletBalanceCredits: { increment: existingTransaction.creditsDelta },
          },
        });

        return { received: true, credited: existingTransaction.creditsDelta };
      });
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

    const matchedPack = CREDIT_PACKS.find(
      (pack) => pack.id === dto.packId && pack.priceDzd === Number(dto.amountDzd),
    );
    if (!matchedPack) {
      throw new BadRequestException('Selected credit pack does not match the transferred amount');
    }

    const proofImageUrl = assertDocumentOwnedBy(dto.proofImageUrl, proUserId, 'proofImageUrl');

    const transaction = await this.prisma.walletTransaction.create({
      data: {
        proId: pro.id,
        type: TransactionType.WALLET_RECHARGE,
        creditsDelta: matchedPack.credits,
        amountDzd: dto.amountDzd,
        paymentGateway: PaymentGateway.BARIDIMOB_OFFLINE,
        proofImageUrl,
        notes: dto.notes?.trim() || null,
        status: 'PENDING', // Awaiting admin approval in Admin portal
      },
    });

    return {
      success: true,
      message: 'Reçu BaridiMob soumis avec succès. Les crédits seront ajoutés après validation administrative.',
      transactionId: transaction.id,
      amountDzd: transaction.amountDzd,
      pendingCredits: matchedPack.credits,
      proofImageUrl: signPrivateDocumentUrl(transaction.proofImageUrl),
      status: transaction.status,
    };
  }
}

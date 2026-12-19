import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Resend } from 'resend';
import * as webpush from 'web-push';
import { escapeHtml, getPrimaryFrontendUrl } from '../../common/utils/env.util';

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  'fcm.googleapis.com',
  'android.googleapis.com',
  '.notify.windows.com',
  '.push.apple.com',
];

function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix,
    );
  } catch {
    return false;
  }
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private resend: Resend | null = null;
  private hasVapid = false;

  constructor(private readonly prisma: PrismaService) {
    if (process.env.RESEND_API_KEY) {
      this.resend = new Resend(process.env.RESEND_API_KEY);
      this.logger.log('📧 Resend Transactional Email initialized');
    } else {
      this.logger.warn('📧 RESEND_API_KEY not found. Emails will be logged to console in sandbox mode.');
    }

    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      try {
        webpush.setVapidDetails(
          process.env.VAPID_SUBJECT || 'mailto:contact@eqdili.dz',
          process.env.VAPID_PUBLIC_KEY,
          process.env.VAPID_PRIVATE_KEY,
        );
        this.hasVapid = true;
        this.logger.log('🔔 Web Push (VAPID) service initialized');
      } catch (err: any) {
        this.hasVapid = false;
        this.logger.warn(`🔔 VAPID keys invalid (${err.message}). Web Push notifications will be simulated in console.`);
      }
    } else {
      this.logger.warn('🔔 VAPID keys not configured. Web Push notifications will be simulated in console.');
    }
  }

  async sendEmail(to: string, subject: string, html: string): Promise<boolean> {
    if (this.resend) {
      try {
        const fromEmail =
          process.env.RESEND_FROM ||
          process.env.RESEND_FROM_EMAIL ||
          'Eqdili <notifications@eqdili.dz>';
        await this.resend.emails.send({
          from: fromEmail,
          to,
          subject,
          html,
        });
        this.logger.log(`📧 Email sent to ${to}: "${subject}"`);
        return true;
      } catch (err: any) {
        this.logger.error(`Failed to send email to ${to}: ${err.message}`);
        return false;
      }
    } else {
      this.logger.log(`[SANDBOX EMAIL] To: ${to} | Subject: "${subject}"\n${html.replace(/<[^>]*>?/gm, ' ').slice(0, 150)}...`);
      return true;
    }
  }

  async savePushSubscription(userId: string, subscription: { endpoint: string; keys: { p256dh: string; auth: string } }) {
    if (!subscription?.endpoint || !isAllowedPushEndpoint(subscription.endpoint)) {
      throw new BadRequestException('Push subscription endpoint must be a trusted HTTPS browser push service');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        pushSubscription: {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
          },
        },
      },
    });
    return { success: true, message: 'Push notification subscription saved' };
  }

  async sendPushNotification(userId: string, title: string, body: string, url = '/') {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { pushSubscription: true },
    });

    if (!user || !user.pushSubscription) {
      return false;
    }

    const payload = JSON.stringify({
      title,
      body,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      data: { url },
    });

    if (this.hasVapid) {
      try {
        await webpush.sendNotification(user.pushSubscription as any, payload);
        this.logger.log(`🔔 Web Push sent to user ${userId}: "${title}"`);
        return true;
      } catch (err: any) {
        this.logger.error(`Failed to dispatch web push to user ${userId}: ${err.message}`);
        return false;
      }
    } else {
      this.logger.log(`[SIMULATED PUSH] User ${userId} | ${title}: ${body}`);
      return true;
    }
  }

  async notifyProsOfNewLead(pros: Array<{ user: { id: string; email?: string | null; phoneNumber?: string | null; languagePref?: string | null } }>, serviceName: string, communeName: string) {
    const frontendUrl = getPrimaryFrontendUrl('https://eqdili.dz');
    for (const pro of pros) {
      const locale = pro.user.languagePref && ['ar', 'fr', 'en'].includes(pro.user.languagePref) ? pro.user.languagePref : 'ar';
      const title =
        locale === 'ar'
          ? `🚨 طلب جديد في ${communeName}!`
          : `🚨 Nouveau Lead à ${communeName} !`;
      const body =
        locale === 'ar'
          ? `عميل بحاجة إلى: ${serviceName}. كن أول من يرسل عرض السعر.`
          : `Un client a besoin de : ${serviceName}. Soyez le premier à envoyer votre devis !`;

      await this.sendPushNotification(pro.user.id, title, body, `/${locale}/pro`);

      if (pro.user.email) {
        await this.sendEmail(
          pro.user.email,
          title,
          `<div style="font-family: sans-serif; padding: 20px;">
            <h2>${escapeHtml(title)}</h2>
            <p>${escapeHtml(body)}</p>
            <p><a href="${escapeHtml(`${frontendUrl}/${locale}/pro`)}" style="background: #004D40; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Voir la demande</a></p>
          </div>`,
        );
      }
    }
  }

  async notifyCustomerOfQuote(customer: { id: string; email?: string | null; fullName: string; languagePref?: string | null }, proBusinessName: string, priceDzd: number, requestId: string) {
    const frontendUrl = getPrimaryFrontendUrl('https://eqdili.dz');
    const locale = customer.languagePref && ['ar', 'fr', 'en'].includes(customer.languagePref) ? customer.languagePref : 'ar';
    const title =
      locale === 'ar'
        ? `💼 عرض سعر جديد من ${proBusinessName}`
        : `💼 Nouveau devis reçu de ${proBusinessName}`;
    const body =
      locale === 'ar'
        ? `السعر التقديري: ${priceDzd} دج. راجع العرض للقبول وكشف رقم التواصل.`
        : `Montant estimé : ${priceDzd} DZD. Consultez le devis pour accepter et obtenir le contact.`;

    await this.sendPushNotification(customer.id, title, body, `/${locale}/request/track/${requestId}`);

    if (customer.email) {
      await this.sendEmail(
        customer.email,
        title,
        `<div style="font-family: sans-serif; padding: 20px;">
          <h2>${escapeHtml(title)}</h2>
          <p>Bonjour ${escapeHtml(customer.fullName)},</p>
          <p>${escapeHtml(body)}</p>
          <p><a href="${escapeHtml(`${frontendUrl}/${locale}/request/track/${requestId}`)}" style="background: #004D40; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Consulter le devis</a></p>
        </div>`,
      );
    }
  }
}

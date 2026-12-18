import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Resend } from 'resend';
import * as webpush from 'web-push';
import { getPrimaryFrontendUrl } from '../../common/utils/env.util';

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

  async savePushSubscription(userId: string, subscription: any) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        pushSubscription: subscription,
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

  async notifyProsOfNewLead(pros: Array<{ user: { id: string; email?: string | null; phoneNumber?: string | null } }>, serviceName: string, communeName: string) {
    const frontendUrl = getPrimaryFrontendUrl('https://eqdili.dz');
    for (const pro of pros) {
      const title = `🚨 Nouveau Lead à ${communeName} !`;
      const body = `Un client a besoin de : ${serviceName}. Soyez le premier à envoyer votre devis !`;
      
      // Dispatch push
      await this.sendPushNotification(pro.user.id, title, body, '/ar/pro');

      // Dispatch email if email exists
      if (pro.user.email) {
        await this.sendEmail(
          pro.user.email,
          title,
          `<div style="font-family: sans-serif; padding: 20px;">
            <h2>${title}</h2>
            <p>${body}</p>
            <p><a href="${frontendUrl}/ar/pro" style="background: #004D40; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Voir la demande</a></p>
          </div>`,
        );
      }
    }
  }

  async notifyCustomerOfQuote(customer: { id: string; email?: string | null; fullName: string }, proBusinessName: string, priceDzd: number, requestId: string) {
    const frontendUrl = getPrimaryFrontendUrl('https://eqdili.dz');
    const title = `💼 Nouveau devis reçu de ${proBusinessName}`;
    const body = `Montant estimé : ${priceDzd} DZD. Consultez le devis pour accepter et obtenir le contact.`;

    await this.sendPushNotification(customer.id, title, body, `/ar/request/track/${requestId}`);

    if (customer.email) {
      await this.sendEmail(
        customer.email,
        title,
        `<div style="font-family: sans-serif; padding: 20px;">
          <h2>${title}</h2>
          <p>Bonjour ${customer.fullName},</p>
          <p>${body}</p>
          <p><a href="${frontendUrl}/ar/request/track/${requestId}" style="background: #004D40; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Consulter le devis</a></p>
        </div>`,
      );
    }
  }
}

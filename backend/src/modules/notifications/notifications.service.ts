import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Resend } from 'resend';
import * as nodemailer from 'nodemailer';
import * as webpush from 'web-push';
import { escapeHtml, getPrimaryFrontendUrl, isProductionRuntime } from '../../common/utils/env.util';

type EmailProvider = 'smtp' | 'resend' | 'none';
type EmailLocale = 'ar' | 'fr' | 'en';

interface EmailTemplateContent {
  locale: EmailLocale;
  title: string;
  bodyHtml: string;
  text: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}

interface OtpEmailCopy {
  subject: string;
  heading: string;
  intro: string;
  expiry: (minutes: number) => string;
  ignore: string;
}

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

function resolveEmailLocale(lang?: string | null, fallback: EmailLocale = 'ar'): EmailLocale {
  const normalized = lang?.trim().toLowerCase();
  if (normalized === 'ar' || normalized === 'fr' || normalized === 'en') {
    return normalized;
  }
  return fallback;
}

function normalizeExpiryMinutes(expiresMinutes: number): number {
  return Number.isFinite(expiresMinutes) && expiresMinutes > 0 ? expiresMinutes : 15;
}

function renderEmailLayout(content: EmailTemplateContent): { html: string; text: string } {
  const dir = content.locale === 'ar' ? 'rtl' : 'ltr';
  const align = content.locale === 'ar' ? 'right' : 'left';
  const brandTitle = content.locale === 'ar' ? 'اقضيلي · Eqdili' : 'Eqdili';
  const ctaHtml =
    content.ctaLabel && content.ctaUrl
      ? `<p style="margin: 24px 0 8px;">
          <a href="${escapeHtml(content.ctaUrl)}" style="display: inline-block; background: #004D40; color: #FFFFFF; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600;">${escapeHtml(content.ctaLabel)}</a>
        </p>`
      : '';
  const footerHtml = content.footerNote
    ? `<p style="margin: 24px 0 0; color: #64748B; font-size: 12px; line-height: 1.5; border-top: 1px solid #E2E8F0; padding-top: 16px;">${escapeHtml(content.footerNote)}</p>`
    : '';

  const html = `<div dir="${dir}" lang="${content.locale}" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background: #F8FAFC; padding: 24px; text-align: ${align}; color: #0F172A;">
  <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 28px;">
    <div style="font-size: 14px; font-weight: 700; color: #004D40; margin-bottom: 16px;">${escapeHtml(brandTitle)}</div>
    <h2 style="margin: 0 0 16px; font-size: 20px; line-height: 1.4; color: #0F172A;">${escapeHtml(content.title)}</h2>
    ${content.bodyHtml}
    ${ctaHtml}
    ${footerHtml}
  </div>
</div>`;

  const textParts = [content.text];
  if (content.ctaLabel && content.ctaUrl) {
    textParts.push(`${content.ctaLabel}: ${content.ctaUrl}`);
  }
  if (content.footerNote) {
    textParts.push(content.footerNote);
  }

  return { html, text: textParts.join('\n\n') };
}

function getVerificationOtpCopy(locale: EmailLocale): OtpEmailCopy {
  switch (locale) {
    case 'fr':
      return {
        subject: 'Votre code de vérification Eqdili',
        heading: 'Vérification de votre adresse e-mail',
        intro: 'Utilisez le code suivant pour vérifier votre compte Eqdili :',
        expiry: (minutes) => `Ce code expire dans ${minutes} minutes.`,
        ignore: "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.",
      };
    case 'en':
      return {
        subject: 'Your Eqdili verification code',
        heading: 'Verify your email address',
        intro: 'Use the following code to verify your Eqdili account:',
        expiry: (minutes) => `This code expires in ${minutes} minutes.`,
        ignore: 'If you did not request this code, you can safely ignore this email.',
      };
    case 'ar':
    default:
      return {
        subject: 'رمز التحقق من بريدك الإلكتروني - اقضيلي',
        heading: 'تأكيد بريدك الإلكتروني',
        intro: 'استخدم رمز التحقق التالي لتفعيل حسابك على اقضيلي:',
        expiry: (minutes) => `ينتهي هذا الرمز خلال ${minutes} دقيقة.`,
        ignore: 'إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة بأمان.',
      };
  }
}

function getPasswordResetOtpCopy(locale: EmailLocale): OtpEmailCopy {
  switch (locale) {
    case 'fr':
      return {
        subject: 'Code de réinitialisation de votre mot de passe Eqdili',
        heading: 'Réinitialisation du mot de passe',
        intro: 'Utilisez le code suivant pour réinitialiser votre mot de passe Eqdili :',
        expiry: (minutes) => `Ce code expire dans ${minutes} minutes.`,
        ignore: "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.",
      };
    case 'en':
      return {
        subject: 'Your Eqdili password reset code',
        heading: 'Reset your password',
        intro: 'Use the following code to reset your Eqdili account password:',
        expiry: (minutes) => `This code expires in ${minutes} minutes.`,
        ignore: 'If you did not request a password reset, you can safely ignore this email.',
      };
    case 'ar':
    default:
      return {
        subject: 'رمز إعادة تعيين كلمة المرور - اقضيلي',
        heading: 'إعادة تعيين كلمة المرور',
        intro: 'استخدم الرمز التالي لإعادة تعيين كلمة مرور حسابك على اقضيلي:',
        expiry: (minutes) => `ينتهي هذا الرمز خلال ${minutes} دقيقة.`,
        ignore: 'إذا لم تطلب إعادة تعيين كلمة المرور، يمكنك تجاهل هذه الرسالة بأمان.',
      };
  }
}

function renderOtpEmail(copy: OtpEmailCopy, locale: EmailLocale, code: string, expiresMinutes: number) {
  const safeExpiry = normalizeExpiryMinutes(expiresMinutes);
  const expiryText = copy.expiry(safeExpiry);
  const bodyHtml = `<p style="margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #334155;">${escapeHtml(copy.intro)}</p>
    <div dir="ltr" style="margin: 20px 0; padding: 16px; background: #F1F5F9; border: 1px dashed #94A3B8; border-radius: 8px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #004D40; unicode-bidi: isolate;">${escapeHtml(code)}</div>
    <p style="margin: 0 0 8px; font-size: 14px; line-height: 1.5; color: #475569;">${escapeHtml(expiryText)}</p>`;
  const text = `${copy.heading}\n\n${copy.intro}\n\n${code}\n\n${expiryText}`;

  return {
    subject: copy.subject,
    ...renderEmailLayout({
      locale,
      title: copy.heading,
      bodyHtml,
      text,
      footerNote: copy.ignore,
    }),
  };
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private emailProvider: EmailProvider = 'none';
  private resend: Resend | null = null;
  private smtpTransporter: nodemailer.Transporter | null = null;
  private smtpFrom: string | null = null;
  private hasVapid = false;

  constructor(private readonly prisma: PrismaService) {
    this.initializeEmailTransport();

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

  private initializeEmailTransport() {
    const configuredProvider = process.env.EMAIL_PROVIDER?.trim().toLowerCase() || '';
    const smtpUser = process.env.SMTP_USER?.trim() || '';
    const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
    const hasSmtpCreds = Boolean(smtpUser && smtpPass);
    const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
    const isProd = isProductionRuntime();

    const shouldUseSmtp =
      configuredProvider === 'smtp' ||
      (!configuredProvider && hasSmtpCreds && !resendApiKey);
    const shouldUseResend =
      configuredProvider === 'resend' ||
      (!configuredProvider && !shouldUseSmtp && Boolean(resendApiKey));

    if (shouldUseSmtp) {
      this.emailProvider = 'smtp';
      if (hasSmtpCreds) {
        const port = Number(process.env.SMTP_PORT || 465);
        this.smtpTransporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
          port,
          secure: port === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });
        this.smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser;
        this.logger.log('📧 Gmail SMTP Transactional Email initialized');
      } else if (isProd) {
        this.logger.error(
          'EMAIL_PROVIDER=smtp is set, but SMTP_USER or SMTP_PASS is missing in production. Emails will fail.',
        );
      } else {
        this.logger.warn(
          'EMAIL_PROVIDER=smtp is set, but SMTP_USER or SMTP_PASS is missing. Emails will be logged in sandbox mode.',
        );
      }
      return;
    }

    if (shouldUseResend) {
      this.emailProvider = 'resend';
      if (resendApiKey) {
        this.resend = new Resend(resendApiKey);
        this.logger.log('📧 Resend Transactional Email initialized');
      } else if (isProd) {
        this.logger.error(
          'EMAIL_PROVIDER=resend is set, but RESEND_API_KEY is missing in production. Emails will fail.',
        );
      } else {
        this.logger.warn(
          'EMAIL_PROVIDER=resend is set, but RESEND_API_KEY is missing. Emails will be logged in sandbox mode.',
        );
      }
      return;
    }

    this.emailProvider = 'none';
    if (configuredProvider) {
      const msg = `Unsupported EMAIL_PROVIDER="${configuredProvider}". Expected "smtp" or "resend".`;
      if (isProd) {
        this.logger.error(`${msg} Emails will fail.`);
      } else {
        this.logger.warn(`${msg} Emails will be logged in sandbox mode.`);
      }
      return;
    }

    if (isProd) {
      this.logger.error(
        'No email provider credentials configured in production (configure SMTP_USER/SMTP_PASS or RESEND_API_KEY). Emails will fail.',
      );
    } else {
      this.logger.warn(
        '📧 No email provider credentials found. Emails will be logged to console in sandbox mode.',
      );
    }
  }

  async sendEmail(to: string, subject: string, html: string, text?: string): Promise<boolean> {
    if (this.emailProvider === 'smtp' && this.smtpTransporter && this.smtpFrom) {
      try {
        const info = await this.smtpTransporter.sendMail({
          from: this.smtpFrom,
          to,
          subject,
          html,
          ...(text !== undefined ? { text } : {}),
        });
        this.logger.log(
          JSON.stringify({
            event: 'email_sent',
            provider: 'smtp',
            to,
            messageId: info?.messageId,
          }),
        );
        return true;
      } catch (err: any) {
        this.logger.error(
          JSON.stringify({
            event: 'email_send_failed',
            provider: 'smtp',
            to,
            errorName: err?.name || 'Error',
            errorCode: err?.code,
            errorMessage: err?.message || 'Unknown SMTP error',
          }),
        );
        return false;
      }
    }

    if (this.emailProvider === 'resend' && this.resend) {
      try {
        const fromEmail =
          process.env.RESEND_FROM?.trim() ||
          process.env.RESEND_FROM_EMAIL?.trim() ||
          'Eqdili <notifications@eqdili.dz>';
        const { data, error } = await this.resend.emails.send({
          from: fromEmail,
          to,
          subject,
          html,
          ...(text !== undefined ? { text } : {}),
        });
        if (error) {
          this.logger.error(
            JSON.stringify({
              event: 'email_send_failed',
              provider: 'resend',
              to,
              errorName: error.name || 'ResendError',
              errorMessage: error.message || 'Unknown Resend error',
              statusCode: (error as any).statusCode,
            }),
          );
          return false;
        }
        this.logger.log(
          JSON.stringify({
            event: 'email_sent',
            provider: 'resend',
            to,
            id: data?.id,
          }),
        );
        return true;
      } catch (err: any) {
        this.logger.error(
          JSON.stringify({
            event: 'email_send_failed',
            provider: 'resend',
            to,
            errorName: err?.name || 'Error',
            errorMessage: err?.message || 'Unknown Resend error',
          }),
        );
        return false;
      }
    }

    if (isProductionRuntime()) {
      this.logger.error(
        JSON.stringify({
          event: 'email_provider_unconfigured',
          provider: this.emailProvider,
          to,
          message: 'Active email provider credentials are missing in production runtime; email was not sent.',
        }),
      );
      return false;
    }

    const preview = (text ?? html.replace(/<[^>]*>?/gm, ' ')).replace(/\s+/g, ' ').trim().slice(0, 150);
    this.logger.log(`[SANDBOX EMAIL] To: ${to} | Subject: "${subject}"\n${preview}...`);
    return true;
  }

  async sendVerificationOtpEmail(
    to: string,
    code: string,
    lang?: string,
    expiresMinutes = 15,
  ): Promise<boolean> {
    const locale = resolveEmailLocale(lang, 'ar');
    const copy = getVerificationOtpCopy(locale);
    const { subject, html, text } = renderOtpEmail(copy, locale, code, expiresMinutes);
    return this.sendEmail(to, subject, html, text);
  }

  async sendPasswordResetOtpEmail(
    to: string,
    code: string,
    lang?: string,
    expiresMinutes = 15,
  ): Promise<boolean> {
    const locale = resolveEmailLocale(lang, 'ar');
    const copy = getPasswordResetOtpCopy(locale);
    const { subject, html, text } = renderOtpEmail(copy, locale, code, expiresMinutes);
    return this.sendEmail(to, subject, html, text);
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
      const locale = resolveEmailLocale(pro.user.languagePref, 'ar');
      const title =
        locale === 'ar'
          ? `🚨 طلب جديد في ${communeName}!`
          : locale === 'en'
            ? `🚨 New lead in ${communeName}!`
            : `🚨 Nouveau Lead à ${communeName} !`;
      const body =
        locale === 'ar'
          ? `عميل بحاجة إلى: ${serviceName}. كن أول من يرسل عرض السعر.`
          : locale === 'en'
            ? `A customer needs: ${serviceName}. Be the first to send your quote!`
            : `Un client a besoin de : ${serviceName}. Soyez le premier à envoyer votre devis !`;
      const ctaLabel =
        locale === 'ar'
          ? 'عرض الطلب'
          : locale === 'en'
            ? 'View request'
            : 'Voir la demande';
      const ctaUrl = `${frontendUrl}/${locale}/pro`;

      await this.sendPushNotification(pro.user.id, title, body, `/${locale}/pro`);

      if (pro.user.email) {
        const { html, text } = renderEmailLayout({
          locale,
          title,
          bodyHtml: `<p style="margin: 0 0 12px; font-size: 15px; line-height: 1.6; color: #334155;">${escapeHtml(body)}</p>`,
          text: `${title}\n\n${body}`,
          ctaLabel,
          ctaUrl,
        });
        await this.sendEmail(pro.user.email, title, html, text);
      }
    }
  }

  async notifyCustomerOfQuote(customer: { id: string; email?: string | null; fullName: string; languagePref?: string | null }, proBusinessName: string, priceDzd: number, requestId: string) {
    const frontendUrl = getPrimaryFrontendUrl('https://eqdili.dz');
    const locale = resolveEmailLocale(customer.languagePref, 'ar');
    const title =
      locale === 'ar'
        ? `💼 عرض سعر جديد من ${proBusinessName}`
        : locale === 'en'
          ? `💼 New quote received from ${proBusinessName}`
          : `💼 Nouveau devis reçu de ${proBusinessName}`;
    const greeting =
      locale === 'ar'
        ? `مرحباً ${customer.fullName}،`
        : locale === 'en'
          ? `Hello ${customer.fullName},`
          : `Bonjour ${customer.fullName},`;
    const body =
      locale === 'ar'
        ? `السعر التقديري: ${priceDzd} دج. راجع العرض للقبول وكشف رقم التواصل.`
        : locale === 'en'
          ? `Estimated price: ${priceDzd} DZD. Review the quote to accept and reveal contact details.`
          : `Montant estimé : ${priceDzd} DZD. Consultez le devis pour accepter et obtenir le contact.`;
    const ctaLabel =
      locale === 'ar'
        ? 'عرض السعر'
        : locale === 'en'
          ? 'View quote'
          : 'Consulter le devis';
    const ctaUrl = `${frontendUrl}/${locale}/request/track/${requestId}`;

    await this.sendPushNotification(customer.id, title, body, `/${locale}/request/track/${requestId}`);

    if (customer.email) {
      const { html, text } = renderEmailLayout({
        locale,
        title,
        bodyHtml: `<p style="margin: 0 0 12px; font-size: 15px; line-height: 1.6; color: #0F172A;">${escapeHtml(greeting)}</p>
          <p style="margin: 0 0 12px; font-size: 15px; line-height: 1.6; color: #334155;">${escapeHtml(body)}</p>`,
        text: `${title}\n\n${greeting}\n\n${body}`,
        ctaLabel,
        ctaUrl,
      });
      await this.sendEmail(customer.email, title, html, text);
    }
  }
}

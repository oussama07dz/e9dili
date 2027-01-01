import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from './notifications.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

jest.mock('resend', () => ({
  Resend: jest.fn(),
}));

const EMAIL_ENV_KEYS = [
  'NODE_ENV',
  'VERCEL',
  'EMAIL_PROVIDER',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_FROM',
  'RESEND_API_KEY',
  'RESEND_FROM',
  'RESEND_FROM_EMAIL',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'FRONTEND_URL',
] as const;

describe('NotificationsService', () => {
  const originalEnv: Record<string, string | undefined> = {};
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
    },
  } as unknown as PrismaService;

  const mockedCreateTransport = nodemailer.createTransport as jest.Mock;
  const mockedResendCtor = Resend as unknown as jest.Mock;

  beforeAll(() => {
    for (const key of EMAIL_ENV_KEYS) {
      originalEnv[key] = process.env[key];
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    for (const key of EMAIL_ENV_KEYS) {
      delete process.env[key];
    }
    process.env.NODE_ENV = 'test';
  });

  afterAll(() => {
    for (const key of EMAIL_ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  describe('SMTP mode', () => {
    it('strips spaces from SMTP_PASS, falls back sender to SMTP_USER, sends HTML + text, and returns true on success', async () => {
      const sendMail = jest.fn().mockResolvedValue({ messageId: '<msg-1@gmail.com>' });
      mockedCreateTransport.mockReturnValue({ sendMail });

      process.env.EMAIL_PROVIDER = ' SMTP ';
      process.env.SMTP_USER = '  alerts@eqdili.dz  ';
      process.env.SMTP_PASS = ' abcd efgh ijkl mnop ';

      const service = new NotificationsService(prisma);

      expect(mockedCreateTransport).toHaveBeenCalledWith({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
          user: 'alerts@eqdili.dz',
          pass: 'abcdefghijklmnop',
        },
      });
      expect(mockedResendCtor).not.toHaveBeenCalled();

      const ok = await service.sendEmail(
        'user@example.com',
        'Test subject',
        '<p>Hello</p>',
        'Hello plain',
      );

      expect(ok).toBe(true);
      expect(sendMail).toHaveBeenCalledWith({
        from: 'alerts@eqdili.dz',
        to: 'user@example.com',
        subject: 'Test subject',
        html: '<p>Hello</p>',
        text: 'Hello plain',
      });
    });

    it('auto-selects SMTP when EMAIL_PROVIDER is unset and RESEND_API_KEY is absent, using custom host/port/from', async () => {
      const sendMail = jest.fn().mockResolvedValue({ messageId: '<msg-2@custom>' });
      mockedCreateTransport.mockReturnValue({ sendMail });

      process.env.SMTP_HOST = ' smtp.custom.dz ';
      process.env.SMTP_PORT = '587';
      process.env.SMTP_USER = 'noreply@eqdili.dz';
      process.env.SMTP_PASS = '1234 5678';
      process.env.SMTP_FROM = ' Eqdili <hello@eqdili.dz> ';

      const service = new NotificationsService(prisma);

      expect(mockedCreateTransport).toHaveBeenCalledWith({
        host: 'smtp.custom.dz',
        port: 587,
        secure: false,
        auth: {
          user: 'noreply@eqdili.dz',
          pass: '12345678',
        },
      });

      await service.sendEmail('user@example.com', 'Subject', '<p>Hi</p>');
      expect(sendMail).toHaveBeenCalledWith({
        from: 'Eqdili <hello@eqdili.dz>',
        to: 'user@example.com',
        subject: 'Subject',
        html: '<p>Hi</p>',
      });
    });

    it('returns false and logs a structured error without secrets or body when SMTP sendMail throws', async () => {
      const sendMail = jest.fn().mockRejectedValue(Object.assign(new Error('Invalid login'), { code: 'EAUTH' }));
      mockedCreateTransport.mockReturnValue({ sendMail });

      process.env.EMAIL_PROVIDER = 'smtp';
      process.env.SMTP_USER = 'alerts@eqdili.dz';
      process.env.SMTP_PASS = 'super secret app pass';

      const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
      const service = new NotificationsService(prisma);
      const otpCode = '849201';

      const ok = await service.sendEmail(
        'user@example.com',
        'OTP',
        `<p>Code ${otpCode}</p>`,
        `Code ${otpCode}`,
      );

      expect(ok).toBe(false);
      expect(errorSpy).toHaveBeenCalled();
      const logged = errorSpy.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).toContain('email_send_failed');
      expect(logged).toContain('smtp');
      expect(logged).not.toContain('super secret app pass');
      expect(logged).not.toContain('supersecretapppass');
      expect(logged).not.toContain(otpCode);
      errorSpy.mockRestore();
    });
  });

  describe('Resend mode', () => {
    it('returns true when Resend resolves with { data: { id }, error: null }', async () => {
      const resendSend = jest.fn().mockResolvedValue({ data: { id: 're_123' }, error: null });
      mockedResendCtor.mockImplementation(() => ({
        emails: { send: resendSend },
      }));

      process.env.EMAIL_PROVIDER = 'resend';
      process.env.RESEND_API_KEY = 're_test_key';
      process.env.RESEND_FROM = 'Eqdili <no-reply@eqdili.dz>';

      const service = new NotificationsService(prisma);
      const ok = await service.sendEmail(
        'user@example.com',
        'Welcome',
        '<p>Welcome</p>',
        'Welcome text',
      );

      expect(ok).toBe(true);
      expect(resendSend).toHaveBeenCalledWith({
        from: 'Eqdili <no-reply@eqdili.dz>',
        to: 'user@example.com',
        subject: 'Welcome',
        html: '<p>Welcome</p>',
        text: 'Welcome text',
      });
    });

    it('logs structured error and returns false when Resend returns { data: null, error }', async () => {
      const resendSend = jest.fn().mockResolvedValue({
        data: null,
        error: { name: 'validation_error', message: 'Domain not verified', statusCode: 403 },
      });
      mockedResendCtor.mockImplementation(() => ({
        emails: { send: resendSend },
      }));

      process.env.RESEND_API_KEY = 're_secret_api_key';
      process.env.RESEND_FROM_EMAIL = 'Eqdili <fallback@eqdili.dz>';

      const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
      const service = new NotificationsService(prisma);
      const otpCode = '654321';

      const ok = await service.sendEmail(
        'user@example.com',
        'Verification',
        `<p>Your code is ${otpCode}</p>`,
        `Your code is ${otpCode}`,
      );

      expect(ok).toBe(false);
      expect(resendSend).toHaveBeenCalledWith(
        expect.objectContaining({ from: 'Eqdili <fallback@eqdili.dz>' }),
      );
      expect(errorSpy).toHaveBeenCalled();
      const logged = errorSpy.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).toContain('email_send_failed');
      expect(logged).toContain('resend');
      expect(logged).toContain('Domain not verified');
      expect(logged).not.toContain('re_secret_api_key');
      expect(logged).not.toContain(otpCode);
      errorSpy.mockRestore();
    });

    it('logs error and returns false when Resend throws', async () => {
      const resendSend = jest.fn().mockRejectedValue(new Error('Network down'));
      mockedResendCtor.mockImplementation(() => ({
        emails: { send: resendSend },
      }));

      process.env.EMAIL_PROVIDER = 'resend';
      process.env.RESEND_API_KEY = 're_secret_throw';

      const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
      const service = new NotificationsService(prisma);

      const ok = await service.sendEmail('user@example.com', 'Subject', '<p>Secret 999888</p>');

      expect(ok).toBe(false);
      const logged = errorSpy.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).toContain('Network down');
      expect(logged).not.toContain('re_secret_throw');
      expect(logged).not.toContain('999888');
      errorSpy.mockRestore();
    });
  });

  describe('missing credentials handling', () => {
    it('returns false in production and never logs SANDBOX EMAIL, body, or OTP content', async () => {
      process.env.NODE_ENV = 'production';
      const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
      const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

      const service = new NotificationsService(prisma);
      const otpCode = '774411';
      const ok = await service.sendVerificationOtpEmail('prod@example.com', otpCode, 'ar', 10);

      expect(ok).toBe(false);
      const allLogs = [
        ...logSpy.mock.calls.map((c) => String(c[0])),
        ...errorSpy.mock.calls.map((c) => String(c[0])),
      ].join('\n');

      expect(allLogs).not.toContain('SANDBOX EMAIL');
      expect(allLogs).not.toContain(otpCode);
      expect(allLogs).not.toContain('استخدم رمز التحقق');
      expect(errorSpy).toHaveBeenCalled();

      logSpy.mockRestore();
      errorSpy.mockRestore();
    });

    it('returns false in production when EMAIL_PROVIDER=smtp is set without SMTP credentials even if RESEND_API_KEY exists', async () => {
      process.env.NODE_ENV = 'production';
      process.env.EMAIL_PROVIDER = 'smtp';
      process.env.RESEND_API_KEY = 're_should_not_be_used';
      const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

      const service = new NotificationsService(prisma);
      const ok = await service.sendPasswordResetOtpEmail('prod@example.com', '112233', 'en');

      expect(ok).toBe(false);
      expect(mockedResendCtor).not.toHaveBeenCalled();
      const logged = errorSpy.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).not.toContain('112233');
      expect(logged).not.toContain('re_should_not_be_used');
      errorSpy.mockRestore();
    });

    it('keeps sandbox logging usable in non-production runtime', async () => {
      process.env.NODE_ENV = 'development';
      const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});

      const service = new NotificationsService(prisma);
      const ok = await service.sendEmail('dev@example.com', 'Dev test', '<p>Hello dev</p>');

      expect(ok).toBe(true);
      const logged = logSpy.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).toContain('[SANDBOX EMAIL]');
      expect(logged).toContain('Hello dev');
      logSpy.mockRestore();
    });
  });

  describe('localized ar/fr/en templates and HTML escaping', () => {
    let sendMail: jest.Mock;
    let service: NotificationsService;

    beforeEach(() => {
      sendMail = jest.fn().mockResolvedValue({ messageId: '<tpl-1>' });
      mockedCreateTransport.mockReturnValue({ sendMail });
      process.env.EMAIL_PROVIDER = 'smtp';
      process.env.SMTP_USER = 'noreply@eqdili.dz';
      process.env.SMTP_PASS = 'pass word';
      process.env.FRONTEND_URL = 'https://eqdili.dz';
      service = new NotificationsService(prisma);
    });

    it('renders Arabic verification OTP email with dir="rtl", plain text, and escaped HTML', async () => {
      const ok = await service.sendVerificationOtpEmail('ar@example.com', '<123456>', 'ar', 10);
      expect(ok).toBe(true);

      const call = sendMail.mock.calls[0][0];
      expect(call.html).toContain('dir="rtl"');
      expect(call.html).toContain('lang="ar"');
      expect(call.html).toContain('dir="ltr"');
      expect(call.html).toContain('&lt;123456&gt;');
      expect(call.html).not.toContain('<123456>');
      expect(call.html).toContain('10');
      expect(call.text).toContain('<123456>');
      expect(call.text).toContain('10');
    });

    it('renders French and English password reset OTP emails cleanly', async () => {
      await service.sendPasswordResetOtpEmail('fr@example.com', '445566', 'fr', 20);
      const frCall = sendMail.mock.calls[0][0];
      expect(frCall.subject).toContain('réinitialisation');
      expect(frCall.html).toContain('dir="ltr"');
      expect(frCall.html).toContain('lang="fr"');
      expect(frCall.html).toContain('445566');
      expect(frCall.text).toContain('20 minutes');

      await service.sendPasswordResetOtpEmail('en@example.com', '998877', 'en', 30);
      const enCall = sendMail.mock.calls[1][0];
      expect(enCall.subject).toContain('password reset');
      expect(enCall.html).toContain('dir="ltr"');
      expect(enCall.html).toContain('lang="en"');
      expect(enCall.html).toContain('998877');
      expect(enCall.text).toContain('30 minutes');
    });

    it('renders notifyProsOfNewLead in ar (dir="rtl"), fr, and en with escaped dynamic values', async () => {
      const unsafeService = '<script>alert("s")</script>';
      const unsafeCommune = 'Biskra & "Chetma"';

      await service.notifyProsOfNewLead(
        [
          { user: { id: 'u-ar', email: 'ar@pro.dz', languagePref: 'ar' } },
          { user: { id: 'u-fr', email: 'fr@pro.dz', languagePref: 'fr' } },
          { user: { id: 'u-en', email: 'en@pro.dz', languagePref: 'en' } },
        ],
        unsafeService,
        unsafeCommune,
      );

      expect(sendMail).toHaveBeenCalledTimes(3);

      const arCall = sendMail.mock.calls[0][0];
      expect(arCall.html).toContain('dir="rtl"');
      expect(arCall.html).toContain('&lt;script&gt;alert(&quot;s&quot;)&lt;/script&gt;');
      expect(arCall.html).toContain('Biskra &amp; &quot;Chetma&quot;');
      expect(arCall.html).not.toContain('<script>');
      expect(arCall.text).toContain('https://eqdili.dz/ar/pro');

      const frCall = sendMail.mock.calls[1][0];
      expect(frCall.html).toContain('dir="ltr"');
      expect(frCall.subject).toContain('Nouveau Lead');
      expect(frCall.html).toContain('Voir la demande');
      expect(frCall.text).toContain('https://eqdili.dz/fr/pro');

      const enCall = sendMail.mock.calls[2][0];
      expect(enCall.html).toContain('dir="ltr"');
      expect(enCall.subject).toContain('New lead in');
      expect(enCall.html).toContain('View request');
      expect(enCall.text).toContain('https://eqdili.dz/en/pro');
    });

    it('renders notifyCustomerOfQuote in ar (dir="rtl"), fr, and en with escaped HTML', async () => {
      const unsafeName = '<b>Karim</b>';
      const unsafePro = 'Pro & Co';

      await service.notifyCustomerOfQuote(
        { id: 'c-ar', email: 'ar@cust.dz', fullName: unsafeName, languagePref: 'ar' },
        unsafePro,
        3500,
        'req-1',
      );
      await service.notifyCustomerOfQuote(
        { id: 'c-fr', email: 'fr@cust.dz', fullName: unsafeName, languagePref: 'fr' },
        unsafePro,
        3500,
        'req-2',
      );
      await service.notifyCustomerOfQuote(
        { id: 'c-en', email: 'en@cust.dz', fullName: unsafeName, languagePref: 'en' },
        unsafePro,
        3500,
        'req-3',
      );

      expect(sendMail).toHaveBeenCalledTimes(3);

      const arCall = sendMail.mock.calls[0][0];
      expect(arCall.html).toContain('dir="rtl"');
      expect(arCall.html).toContain('&lt;b&gt;Karim&lt;/b&gt;');
      expect(arCall.html).toContain('Pro &amp; Co');
      expect(arCall.html).toContain('3500');
      expect(arCall.text).toContain('https://eqdili.dz/ar/request/track/req-1');

      const frCall = sendMail.mock.calls[1][0];
      expect(frCall.html).toContain('lang="fr"');
      expect(frCall.subject).toContain('Nouveau devis reçu');
      expect(frCall.html).toContain('Consulter le devis');
      expect(frCall.text).toContain('https://eqdili.dz/fr/request/track/req-2');

      const enCall = sendMail.mock.calls[2][0];
      expect(enCall.html).toContain('lang="en"');
      expect(enCall.subject).toContain('New quote received');
      expect(enCall.html).toContain('Hello');
      expect(enCall.html).toContain('View quote');
      expect(enCall.text).toContain('https://eqdili.dz/en/request/track/req-3');
    });
  });
});

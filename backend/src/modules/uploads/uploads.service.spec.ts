import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import * as fs from 'fs';
import {
  UploadsService,
  assertDocumentOwnedBy,
  verifyDocumentSignature,
} from './uploads.service';
import { UploadsController } from './uploads.controller';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

const PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PDF_BUFFER = Buffer.from('%PDF-1.7 test document content');

describe('UploadsService & UploadsController Unit Tests', () => {
  let service: UploadsService;

  beforeEach(() => {
    service = new UploadsService();
  });

  it('should protect image upload endpoint with JwtAuthGuard', () => {
    const guards = Reflect.getMetadata('__guards__', UploadsController.prototype.uploadImage);
    expect(guards).toBeDefined();
    expect(guards).toContain(JwtAuthGuard);
  });

  it('should derive safe extension from MIME type and verify PNG magic bytes', async () => {
    const fakeFile = {
      originalname: 'evil.html.exe',
      mimetype: 'image/png',
      size: PNG_BUFFER.length,
      buffer: PNG_BUFFER,
    } as any;

    const writeSpy = jest.spyOn(fs.promises, 'writeFile').mockResolvedValue(undefined);
    const result = await service.saveFile(fakeFile, 'images');

    expect(result.filename.endsWith('.png')).toBe(true);
    expect(result.filename).not.toContain('.exe');
    expect(result.url).toMatch(/^\/uploads\/images\/.+\.png$/);
    writeSpy.mockRestore();
  });

  it('should reject files whose content does not match declared MIME type (magic bytes)', async () => {
    const spoofed = {
      originalname: 'xss.jpg',
      mimetype: 'image/jpeg',
      size: 20,
      buffer: Buffer.from('<script>alert(1)</script>'),
    } as any;

    await expect(service.saveFile(spoofed, 'images')).rejects.toThrow(BadRequestException);
  });

  it('should reject disallowed MIME types', async () => {
    const badFile = {
      originalname: 'script.js',
      mimetype: 'application/javascript',
      size: 10,
      buffer: Buffer.from('alert(1)'),
    } as any;

    await expect(service.saveFile(badFile, 'documents', 'user-1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('should store private documents under ownerId and return signed URL (never /object/public/)', async () => {
    const prevEnv = {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_PRIVATE_BUCKET: process.env.SUPABASE_PRIVATE_BUCKET,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    };
    process.env.SUPABASE_URL = 'https://demo.supabase.co/';
    process.env.SUPABASE_PRIVATE_BUCKET = 'eqdili-private';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(''),
    } as any);

    try {
      const result = await service.saveFile(
        {
          originalname: 'cni.pdf',
          mimetype: 'application/pdf',
          size: PDF_BUFFER.length,
          buffer: PDF_BUFFER,
        } as any,
        'documents',
        'user-owner-123',
      );

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [calledUrl] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(calledUrl).toMatch(
        /^https:\/\/demo\.supabase\.co\/storage\/v1\/object\/eqdili-private\/documents\/user-owner-123\/.+\.pdf$/,
      );
      expect(result.url).toMatch(/^\/api\/v1\/uploads\/documents\/user-owner-123\/.+\.pdf$/);
      expect(result.signedUrl).toContain('?exp=');
      expect(result.signedUrl).toContain('&sig=');

      const urlObj = new URL(`http://localhost${result.signedUrl}`);
      expect(
        verifyDocumentSignature(
          'user-owner-123',
          result.filename,
          urlObj.searchParams.get('exp')!,
          urlObj.searchParams.get('sig')!,
        ),
      ).toBe(true);
      expect(assertDocumentOwnedBy(result.url, 'user-owner-123', 'idCardFrontUrl')).toBe(
        result.url,
      );
      expect(() =>
        assertDocumentOwnedBy(result.url, 'other-user-999', 'idCardFrontUrl'),
      ).toThrow(BadRequestException);
    } finally {
      fetchSpy.mockRestore();
      if (prevEnv.SUPABASE_URL === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevEnv.SUPABASE_URL;
      if (prevEnv.SUPABASE_PRIVATE_BUCKET === undefined) delete process.env.SUPABASE_PRIVATE_BUCKET;
      else process.env.SUPABASE_PRIVATE_BUCKET = prevEnv.SUPABASE_PRIVATE_BUCKET;
      if (prevEnv.SUPABASE_SERVICE_ROLE_KEY === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevEnv.SUPABASE_SERVICE_ROLE_KEY;
    }
  });

  it('should upload public images to Supabase Storage when configured', async () => {
    const prevEnv = {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    };
    process.env.SUPABASE_URL = 'https://demo.supabase.co/';
    process.env.SUPABASE_STORAGE_BUCKET = 'eqdili-media';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(''),
    } as any);

    try {
      const result = await service.saveFile(
        {
          originalname: 'photo.jpg',
          mimetype: 'image/jpeg',
          size: JPEG_BUFFER.length,
          buffer: JPEG_BUFFER,
        } as any,
        'images',
      );

      expect(result.url).toMatch(
        /^https:\/\/demo\.supabase\.co\/storage\/v1\/object\/public\/eqdili-media\/images\/.+\.jpg$/,
      );
    } finally {
      fetchSpy.mockRestore();
      if (prevEnv.SUPABASE_URL === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevEnv.SUPABASE_URL;
      if (prevEnv.SUPABASE_STORAGE_BUCKET === undefined) delete process.env.SUPABASE_STORAGE_BUCKET;
      else process.env.SUPABASE_STORAGE_BUCKET = prevEnv.SUPABASE_STORAGE_BUCKET;
      if (prevEnv.SUPABASE_SERVICE_ROLE_KEY === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevEnv.SUPABASE_SERVICE_ROLE_KEY;
    }
  });

  it('should send apikey without Bearer Authorization header for sb_secret_ keys', async () => {
    const prevEnv = {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_PRIVATE_BUCKET: process.env.SUPABASE_PRIVATE_BUCKET,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    };
    process.env.SUPABASE_URL = 'https://demo.supabase.co/';
    process.env.SUPABASE_PRIVATE_BUCKET = 'eqdili-private';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key_value';

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(''),
    } as any);

    try {
      await service.saveFile(
        {
          originalname: 'cni.pdf',
          mimetype: 'application/pdf',
          size: PDF_BUFFER.length,
          buffer: PDF_BUFFER,
        } as any,
        'documents',
        'user-owner-123',
      );

      const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      const headers = init.headers as Record<string, string>;
      expect(headers.apikey).toBe('sb_secret_test_key_value');
      expect(headers.Authorization).toBeUndefined();
    } finally {
      fetchSpy.mockRestore();
      if (prevEnv.SUPABASE_URL === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevEnv.SUPABASE_URL;
      if (prevEnv.SUPABASE_PRIVATE_BUCKET === undefined) delete process.env.SUPABASE_PRIVATE_BUCKET;
      else process.env.SUPABASE_PRIVATE_BUCKET = prevEnv.SUPABASE_PRIVATE_BUCKET;
      if (prevEnv.SUPABASE_SERVICE_ROLE_KEY === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevEnv.SUPABASE_SERVICE_ROLE_KEY;
    }
  });

  it('should throw on Vercel when Supabase Storage credentials are missing', async () => {
    const prevEnv = {
      VERCEL: process.env.VERCEL,
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    };
    process.env.VERCEL = '1';
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      await expect(
        service.saveFile(
          {
            originalname: 'photo.png',
            mimetype: 'image/png',
            size: PNG_BUFFER.length,
            buffer: PNG_BUFFER,
          } as any,
          'images',
        ),
      ).rejects.toThrow(InternalServerErrorException);

      await expect(
        service.saveFile(
          {
            originalname: 'photo.png',
            mimetype: 'image/png',
            size: PNG_BUFFER.length,
            buffer: PNG_BUFFER,
          } as any,
          'images',
        ),
      ).rejects.not.toThrow(/SUPABASE_SERVICE_ROLE_KEY|SUPABASE_URL/);
    } finally {
      if (prevEnv.VERCEL === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevEnv.VERCEL;
      if (prevEnv.SUPABASE_URL === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevEnv.SUPABASE_URL;
      if (prevEnv.SUPABASE_SERVICE_ROLE_KEY === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevEnv.SUPABASE_SERVICE_ROLE_KEY;
    }
  });
});

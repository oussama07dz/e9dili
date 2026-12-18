import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import * as fs from 'fs';
import { UploadsService } from './uploads.service';
import { UploadsController } from './uploads.controller';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

describe('UploadsService & UploadsController Unit Tests', () => {
  let service: UploadsService;

  beforeEach(() => {
    service = new UploadsService();
  });

  it('should protect UploadsController with JwtAuthGuard', () => {
    const guards = Reflect.getMetadata('__guards__', UploadsController);
    expect(guards).toBeDefined();
    expect(guards).toContain(JwtAuthGuard);
  });

  it('should derive safe extension from MIME type rather than original filename', async () => {
    const fakeFile = {
      originalname: 'evil.html.exe',
      mimetype: 'image/png',
      size: 12,
      buffer: Buffer.from('fake-png-data'),
    } as any;

    const writeSpy = jest.spyOn(fs.promises, 'writeFile').mockResolvedValue(undefined);
    const result = await service.saveFile(fakeFile, 'images');

    expect(result.filename.endsWith('.png')).toBe(true);
    expect(result.filename).not.toContain('.exe');
    expect(result.url).toMatch(/^\/uploads\/images\/.+\.png$/);
    writeSpy.mockRestore();
  });

  it('should reject disallowed MIME types', async () => {
    const badFile = {
      originalname: 'script.js',
      mimetype: 'application/javascript',
      size: 10,
      buffer: Buffer.from('alert(1)'),
    } as any;

    await expect(service.saveFile(badFile, 'documents')).rejects.toThrow(BadRequestException);
  });

  it('should upload to Supabase Storage and return public URL when configured', async () => {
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
      const fakeFile = {
        originalname: 'photo.jpg',
        mimetype: 'image/jpeg',
        size: 16,
        buffer: Buffer.from('fake-jpeg-buffer'),
      } as any;

      const result = await service.saveFile(fakeFile, 'images');

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(calledUrl).toMatch(/^https:\/\/demo\.supabase\.co\/storage\/v1\/object\/eqdili-media\/images\/.+\.jpg$/);
      expect((calledInit.headers as Record<string, string>).Authorization).toBe('Bearer test-service-key');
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
      const fakeFile = {
        originalname: 'photo.png',
        mimetype: 'image/png',
        size: 8,
        buffer: Buffer.from('png-data'),
      } as any;

      await expect(service.saveFile(fakeFile, 'images')).rejects.toThrow(InternalServerErrorException);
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

import { BadRequestException } from '@nestjs/common';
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
});

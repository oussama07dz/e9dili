import { Injectable, BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const ALLOWED_SUBFOLDERS = new Set(['', 'images', 'audio', 'documents']);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'audio/webm': '.webm',
  'video/webm': '.webm',
  'audio/mp4': '.mp4',
  'video/mp4': '.mp4',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/mpeg': '.mp3',
  'audio/aac': '.aac',
};

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private readonly uploadDir = path.resolve(process.cwd(), 'uploads');

  async saveFile(file: Express.Multer.File, subfolder = ''): Promise<{ url: string; filename: string; size: number }> {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    if (!ALLOWED_SUBFOLDERS.has(subfolder)) {
      throw new BadRequestException('Invalid upload category');
    }

    const mimeBase = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    const ext = MIME_TO_EXT[mimeBase];
    if (!ext) {
      throw new BadRequestException(`Unsupported file MIME type: ${file.mimetype || 'unknown'}`);
    }

    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const filename = `${uniqueSuffix}${ext}`;
    const objectPath = subfolder ? `${subfolder}/${filename}` : filename;

    const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const bucket = (process.env.SUPABASE_STORAGE_BUCKET || 'eqdili-media').trim();

    if (supabaseUrl && supabaseServiceKey) {
      const encodedBucket = encodeURIComponent(bucket);
      const encodedObjectPath = objectPath.split('/').map(encodeURIComponent).join('/');
      const uploadEndpoint = `${supabaseUrl}/storage/v1/object/${encodedBucket}/${encodedObjectPath}`;

      const response = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${supabaseServiceKey}`,
          apikey: supabaseServiceKey,
          'Content-Type': mimeBase,
          'x-upsert': 'false',
        },
        body: new Uint8Array(file.buffer),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        this.logger.error(`Supabase Storage upload failed (${response.status}): ${errText}`);
        throw new InternalServerErrorException('Failed to upload file to storage');
      }

      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${encodedBucket}/${encodedObjectPath}`;
      return {
        url: publicUrl,
        filename,
        size: file.size,
      };
    }

    if (process.env.VERCEL) {
      throw new InternalServerErrorException(
        'Supabase Storage is not configured (set SUPABASE_URL, SUPABASE_STORAGE_BUCKET, and SUPABASE_SERVICE_ROLE_KEY)',
      );
    }

    const targetDir = subfolder ? path.join(this.uploadDir, subfolder) : this.uploadDir;
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const filePath = path.join(targetDir, filename);
    await fs.promises.writeFile(filePath, file.buffer);

    const relativeUrl = `/uploads/${objectPath}`;
    return {
      url: relativeUrl,
      filename,
      size: file.size,
    };
  }
}

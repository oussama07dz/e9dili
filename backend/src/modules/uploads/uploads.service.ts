import { Injectable, BadRequestException } from '@nestjs/common';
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
  private readonly uploadDir = path.resolve(process.cwd(), 'uploads');

  constructor() {
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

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

    const targetDir = subfolder ? path.join(this.uploadDir, subfolder) : this.uploadDir;
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const filename = `${uniqueSuffix}${ext}`;
    const filePath = path.join(targetDir, filename);

    await fs.promises.writeFile(filePath, file.buffer);

    const relativeUrl = subfolder ? `/uploads/${subfolder}/${filename}` : `/uploads/${filename}`;
    return {
      url: relativeUrl,
      filename,
      size: file.size,
    };
  }
}

import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { getUploadSigningSecret } from '../../common/utils/env.util';

const ALLOWED_SUBFOLDERS = new Set(['', 'images', 'audio', 'documents']);
const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9._-]+$/;
const PRIVATE_DOC_URL_REGEX = /^(?:https?:\/\/[^/]+)?\/api\/v1\/uploads\/documents\/([^/?#]+)\/([^/?#]+)(?:\?.*)?$/;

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

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.webm': 'audio/webm',
  '.mp4': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
};

function matchesMagicBytes(buf: Buffer, mimeBase: string): boolean {
  if (!buf || buf.length < 4) return false;
  switch (mimeBase) {
    case 'image/jpeg':
    case 'image/jpg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/png':
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    case 'image/gif':
      return buf.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'image/webp':
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'audio/webm':
    case 'video/webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    case 'audio/mp4':
    case 'video/mp4':
      return buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'audio/ogg':
      return buf.subarray(0, 4).toString('ascii') === 'OggS';
    case 'audio/wav':
    case 'audio/x-wav':
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WAVE'
      );
    case 'audio/mpeg':
      return (
        buf.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );
    case 'audio/aac':
      return (
        (buf[0] === 0xff && (buf[1] === 0xf1 || buf[1] === 0xf9)) ||
        (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp')
      );
    default:
      return false;
  }
}

export function extractDocumentPathParts(url: string): { ownerId: string; filename: string } | null {
  if (!url || typeof url !== 'string') return null;
  const match = url.trim().match(PRIVATE_DOC_URL_REGEX);
  if (!match) return null;
  const ownerId = decodeURIComponent(match[1]);
  const filename = decodeURIComponent(match[2]);
  if (!SAFE_SEGMENT_REGEX.test(ownerId) || !SAFE_SEGMENT_REGEX.test(filename)) return null;
  if (ownerId.includes('..') || filename.includes('..')) return null;
  return { ownerId, filename };
}

export function buildDocumentSignature(ownerId: string, filename: string, exp: number): string {
  return crypto
    .createHmac('sha256', getUploadSigningSecret())
    .update(`doc:${ownerId}/${filename}:${exp}`)
    .digest('hex');
}

export function verifyDocumentSignature(
  ownerId: string,
  filename: string,
  expRaw?: string,
  sigRaw?: string,
): boolean {
  if (!expRaw || !sigRaw) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = buildDocumentSignature(ownerId, filename, exp);
  const providedBuf = Buffer.from(sigRaw.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Returns a canonical unsigned private document URL with a short-lived HMAC signature
 * attached so authorized views can load images/PDFs safely without public buckets.
 */
export function signPrivateDocumentUrl(
  url: string | null | undefined,
  ttlSeconds = 900,
): string | null {
  if (!url) return null;
  const parts = extractDocumentPathParts(url);
  if (!parts) return url;
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = buildDocumentSignature(parts.ownerId, parts.filename, exp);
  return `/api/v1/uploads/documents/${encodeURIComponent(parts.ownerId)}/${encodeURIComponent(parts.filename)}?exp=${exp}&sig=${sig}`;
}

/**
 * Strips any signature query string and verifies the document URL belongs to `ownerId`.
 * Prevents users from attaching another user's uploaded KYC or receipt file.
 */
export function assertDocumentOwnedBy(url: string, ownerId: string, fieldName: string): string {
  const parts = extractDocumentPathParts(url);
  if (!parts) {
    throw new BadRequestException(
      `${fieldName} must be a valid private document URL returned by POST /uploads/document`,
    );
  }
  if (parts.ownerId !== ownerId) {
    throw new BadRequestException(`${fieldName} does not belong to the current user`);
  }
  return `/api/v1/uploads/documents/${encodeURIComponent(parts.ownerId)}/${encodeURIComponent(parts.filename)}`;
}

function buildSupabaseStorageHeaders(
  serviceKey: string,
  extra?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: serviceKey,
    ...(extra || {}),
  };
  // New sb_secret_* keys are non-JWT API keys and should use apikey only.
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private readonly uploadDir = path.resolve(process.cwd(), 'uploads');

  async saveFile(
    file: Express.Multer.File,
    subfolder = '',
    ownerId?: string,
  ): Promise<{ url: string; signedUrl?: string; filename: string; size: number }> {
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

    if (!matchesMagicBytes(file.buffer, mimeBase)) {
      throw new BadRequestException(
        `File content does not match declared MIME type (${mimeBase})`,
      );
    }

    const isPrivateDoc = subfolder === 'documents';
    if (isPrivateDoc && (!ownerId || !SAFE_SEGMENT_REGEX.test(ownerId) || ownerId.includes('..'))) {
      throw new BadRequestException('Owner ID is required for document uploads');
    }

    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const filename = `${uniqueSuffix}${ext}`;
    const objectPath = isPrivateDoc
      ? `documents/${ownerId}/${filename}`
      : subfolder
      ? `${subfolder}/${filename}`
      : filename;

    const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const publicBucket = (process.env.SUPABASE_STORAGE_BUCKET || 'eqdili-media').trim();
    const privateBucket = (process.env.SUPABASE_PRIVATE_BUCKET || 'eqdili-private').trim();
    const targetBucket = isPrivateDoc ? privateBucket : publicBucket;

    if (supabaseUrl && supabaseServiceKey) {
      const encodedBucket = encodeURIComponent(targetBucket);
      const encodedObjectPath = objectPath.split('/').map(encodeURIComponent).join('/');
      const uploadEndpoint = `${supabaseUrl}/storage/v1/object/${encodedBucket}/${encodedObjectPath}`;

      const response = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: buildSupabaseStorageHeaders(supabaseServiceKey, {
          'Content-Type': mimeBase,
          'x-upsert': 'false',
        }),
        body: new Uint8Array(file.buffer),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        this.logger.error(`Supabase Storage upload failed (${response.status}): ${errText}`);
        throw new InternalServerErrorException('Failed to upload file to storage');
      }

      if (isPrivateDoc) {
        const canonicalUrl = `/api/v1/uploads/documents/${encodeURIComponent(ownerId!)}/${encodeURIComponent(filename)}`;
        return {
          url: canonicalUrl,
          signedUrl: signPrivateDocumentUrl(canonicalUrl)!,
          filename,
          size: file.size,
        };
      }

      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${encodedBucket}/${encodedObjectPath}`;
      return {
        url: publicUrl,
        filename,
        size: file.size,
      };
    }

    if (process.env.VERCEL) {
      const missingVars: string[] = [];
      if (!supabaseUrl) missingVars.push('SUPABASE_URL');
      if (!supabaseServiceKey) missingVars.push('SUPABASE_SERVICE_ROLE_KEY');
      this.logger.error(
        `Supabase Storage is not configured on Vercel (missing: ${missingVars.join(', ')})`,
      );
      throw new InternalServerErrorException(
        'File storage service is temporarily unavailable. Please try again later.',
      );
    }

    const relativeDir = isPrivateDoc ? path.join('documents', ownerId!) : subfolder;
    const targetDir = relativeDir ? path.join(this.uploadDir, relativeDir) : this.uploadDir;
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const filePath = path.resolve(targetDir, filename);
    if (!filePath.startsWith(this.uploadDir + path.sep)) {
      throw new BadRequestException('Invalid upload path');
    }
    await fs.promises.writeFile(filePath, file.buffer);

    if (isPrivateDoc) {
      const canonicalUrl = `/api/v1/uploads/documents/${encodeURIComponent(ownerId!)}/${encodeURIComponent(filename)}`;
      return {
        url: canonicalUrl,
        signedUrl: signPrivateDocumentUrl(canonicalUrl)!,
        filename,
        size: file.size,
      };
    }

    const relativeUrl = `/uploads/${objectPath}`;
    return {
      url: relativeUrl,
      filename,
      size: file.size,
    };
  }

  async readPrivateDocument(
    ownerId: string,
    filename: string,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    if (
      !SAFE_SEGMENT_REGEX.test(ownerId) ||
      !SAFE_SEGMENT_REGEX.test(filename) ||
      ownerId.includes('..') ||
      filename.includes('..')
    ) {
      throw new BadRequestException('Invalid document path');
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';

    const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const privateBucket = (process.env.SUPABASE_PRIVATE_BUCKET || 'eqdili-private').trim();

    if (supabaseUrl && supabaseServiceKey) {
      const encodedBucket = encodeURIComponent(privateBucket);
      const objectPath = `documents/${ownerId}/${filename}`
        .split('/')
        .map(encodeURIComponent)
        .join('/');
      const downloadEndpoint = `${supabaseUrl}/storage/v1/object/authenticated/${encodedBucket}/${objectPath}`;

      const response = await fetch(downloadEndpoint, {
        headers: buildSupabaseStorageHeaders(supabaseServiceKey),
      });

      if (response.status === 404) {
        throw new NotFoundException('Document not found');
      }
      if (!response.ok) {
        this.logger.error(`Supabase private download failed (${response.status})`);
        throw new InternalServerErrorException('Failed to retrieve private document');
      }

      const arrayBuffer = await response.arrayBuffer();
      return {
        buffer: Buffer.from(arrayBuffer),
        contentType: response.headers.get('content-type') || contentType,
        filename,
      };
    }

    const filePath = path.resolve(this.uploadDir, 'documents', ownerId, filename);
    if (!filePath.startsWith(path.resolve(this.uploadDir, 'documents') + path.sep)) {
      throw new BadRequestException('Invalid document path');
    }
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('Document not found');
    }

    const buffer = await fs.promises.readFile(filePath);
    return { buffer, contentType, filename };
  }
}

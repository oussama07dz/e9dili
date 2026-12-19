import {
  Controller,
  Post,
  Get,
  Param,
  Query,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { UserRole } from '@prisma/client';
import { UploadsService, verifyDocumentSignature } from './uploads.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { getPublicApiBaseUrl, getJwtSecret } from '../../common/utils/env.util';
import { parseCookieHeader } from '../../common/utils/guest-cookie.util';

const MAX_UPLOAD_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (fits under Vercel's 4.5 MB request body limit)

function getFullUrl(url: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  return `${getPublicApiBaseUrl()}${url.startsWith('/') ? '' : '/'}${url}`;
}

@ApiTags('Uploads & Media Engine')
@Controller('uploads')
export class UploadsController {
  constructor(
    private readonly uploadsService: UploadsService,
    private readonly jwtService: JwtService,
  ) {}

  @Post('image')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Upload an image file (JPEG, PNG, WebP)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'File uploaded successfully' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
      fileFilter: (req, file, cb) => {
        if (!file.mimetype.match(/^image\/(jpeg|png|webp|gif|jpg)$/i)) {
          return cb(new BadRequestException('Only image files (JPEG, PNG, WebP) are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Image file is required');
    const result = await this.uploadsService.saveFile(file, 'images');
    return {
      ...result,
      fullUrl: getFullUrl(result.url),
    };
  }

  @Post('audio')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Upload a voice note memo (WebM, MP4, WAV, OGG)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Audio uploaded successfully' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
      fileFilter: (req, file, cb) => {
        if (!file.mimetype.match(/^audio\/(webm|mp4|ogg|wav|mpeg|aac)|video\/webm|video\/mp4$/i)) {
          return cb(new BadRequestException('Only audio files (WebM, MP4, WAV, OGG) are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  async uploadAudio(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Audio file is required');
    const result = await this.uploadsService.saveFile(file, 'audio');
    return {
      ...result,
      fullUrl: getFullUrl(result.url),
    };
  }

  @Post('document')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Upload a private document or receipt slip (PDF, JPEG, PNG)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Document uploaded to private storage' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
      fileFilter: (req, file, cb) => {
        if (!file.mimetype.match(/^(application\/pdf|image\/(jpeg|png|webp|jpg))$/i)) {
          return cb(new BadRequestException('Only PDF and image files are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  async uploadDocument(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser('id') userId: string,
  ) {
    if (!file) throw new BadRequestException('Document file is required');
    const result = await this.uploadsService.saveFile(file, 'documents', userId);
    return {
      ...result,
      fullUrl: getFullUrl(result.signedUrl || result.url),
    };
  }

  @Get('documents/:ownerId/:filename')
  @ApiOperation({
    summary: 'Download a private KYC document, receipt slip, or devis PDF',
    description: 'Requires either a valid short-lived HMAC signature or a JWT belonging to the owner/ADMIN.',
  })
  async getPrivateDocument(
    @Param('ownerId') ownerId: string,
    @Param('filename') filename: string,
    @Query('exp') exp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const hasValidSig = verifyDocumentSignature(ownerId, filename, exp, sig);

    if (!hasValidSig) {
      const authHeader = req.headers.authorization;
      const cookies = parseCookieHeader(
        typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined,
      );
      const token = authHeader?.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : cookies['eqdili_token'];

      if (!token) {
        throw new UnauthorizedException('Authentication or valid signed URL required');
      }

      let payload: { sub?: string; role?: string };
      try {
        payload = this.jwtService.verify(token, { secret: getJwtSecret() });
      } catch {
        throw new UnauthorizedException('Invalid or expired token');
      }

      if (payload.sub !== ownerId && payload.role !== UserRole.ADMIN) {
        throw new ForbiddenException('You are not authorized to access this document');
      }
    }

    const doc = await this.uploadsService.readPrivateDocument(ownerId, filename);
    res.setHeader('Content-Type', doc.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${doc.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(doc.buffer);
  }
}

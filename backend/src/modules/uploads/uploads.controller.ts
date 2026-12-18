import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  Req,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Request } from 'express';
import { UploadsService } from './uploads.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

const MAX_UPLOAD_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (fits under Vercel's 4.5 MB request body limit)

function getFullUrl(req: Request, url: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  const host = req.get('host') || 'localhost:3000';
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || req.protocol || 'http';
  return `${protocol}://${host}${url}`;
}

@ApiTags('Uploads & Media Engine')
@Controller('uploads')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('image')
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
  async uploadImage(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
    if (!file) throw new BadRequestException('Image file is required');
    const result = await this.uploadsService.saveFile(file, 'images');
    return {
      ...result,
      fullUrl: getFullUrl(req, result.url),
    };
  }

  @Post('audio')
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
  async uploadAudio(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
    if (!file) throw new BadRequestException('Audio file is required');
    const result = await this.uploadsService.saveFile(file, 'audio');
    return {
      ...result,
      fullUrl: getFullUrl(req, result.url),
    };
  }

  @Post('document')
  @ApiOperation({ summary: 'Upload a document or receipt slip (PDF, JPEG, PNG)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Document uploaded successfully' })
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
  async uploadDocument(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
    if (!file) throw new BadRequestException('Document file is required');
    const result = await this.uploadsService.saveFile(file, 'documents');
    return {
      ...result,
      fullUrl: getFullUrl(req, result.url),
    };
  }
}

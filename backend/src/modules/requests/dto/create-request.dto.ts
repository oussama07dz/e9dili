import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UrgencyLevel } from '@prisma/client';

export class CreateRequestDto {
  @ApiProperty({ example: 'reparation-climatiseur', description: 'Service slug or UUID' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  serviceSlug: string;

  @ApiProperty({ example: 7, description: 'Wilaya code (e.g. 7 for Biskra)' })
  @IsInt()
  wilayaCode: number;

  @ApiProperty({ example: 1, description: 'Commune ID (e.g. 1 for Biskra Ville, 3 for Chetma)' })
  @IsInt()
  communeId: number;

  @ApiPropertyOptional({ example: 34.8517, description: 'Latitude centroid or GPS location' })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: 5.728, description: 'Longitude centroid or GPS location' })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 'Cité El Alia, Bâtiment 14' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  addressNotes?: string;

  @ApiPropertyOptional({ enum: UrgencyLevel, default: UrgencyLevel.EMERGENCY })
  @IsOptional()
  @IsEnum(UrgencyLevel)
  urgency?: UrgencyLevel;

  @ApiPropertyOptional({ example: '2026-11-10T10:00:00Z' })
  @IsOptional()
  @IsISO8601()
  scheduledFor?: string;

  @ApiProperty({
    example: {
      system_type: 'SPLIT_WALL',
      issue_type: 'GAS_REFILL',
      brand: 'CONDOR',
    },
    description: 'Dynamic JSON responses according to the service intake JSONSchema',
  })
  @IsObject()
  intakeResponses: Record<string, any>;

  @ApiPropertyOptional({
    example: '/uploads/audio/sample.webm',
    description: '30-second spoken Darija audio memo URL (data URIs rejected)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  voiceNoteUrl?: string;

  @ApiPropertyOptional({
    example: ['/uploads/images/photo1.jpg'],
    description: 'Breakdown photo URLs (max 5)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  photoUrls?: string[];
}

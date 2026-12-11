import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UrgencyLevel } from '@prisma/client';

export class CustomerContactInfoDto {
  @ApiProperty({ example: 'Mohamed Cherif' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ example: '+213661234567' })
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @ApiPropertyOptional({ example: 'mohamed@example.com' })
  @IsOptional()
  @IsString()
  email?: string;
}

export class CreateRequestDto {
  @ApiProperty({ example: 'reparation-climatiseur', description: 'Service slug or UUID' })
  @IsString()
  @IsNotEmpty()
  serviceSlug: string;

  @ApiProperty({ example: 7, description: 'Wilaya code (e.g. 7 for Biskra)' })
  @IsNumber()
  wilayaCode: number;

  @ApiProperty({ example: 1, description: 'Commune ID (e.g. 1 for Biskra Ville, 3 for Chetma)' })
  @IsNumber()
  communeId: number;

  @ApiPropertyOptional({ example: 34.8517, description: 'Latitude centroid or GPS location' })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: 5.7280, description: 'Longitude centroid or GPS location' })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 'Cité El Alia, Bâtiment 14' })
  @IsOptional()
  @IsString()
  addressNotes?: string;

  @ApiPropertyOptional({ enum: UrgencyLevel, default: UrgencyLevel.EMERGENCY })
  @IsOptional()
  @IsEnum(UrgencyLevel)
  urgency?: UrgencyLevel;

  @ApiPropertyOptional({ example: '2026-11-10T10:00:00Z' })
  @IsOptional()
  @IsString()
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
    example: 'https://avzkklypexdfmxmovbxp.supabase.co/storage/v1/object/public/eqdili-media/voice-notes/sample.webm',
    description: '30-second spoken Darija audio memo URL',
  })
  @IsOptional()
  @IsString()
  voiceNoteUrl?: string;

  @ApiPropertyOptional({
    example: ['https://example.com/photo1.jpg'],
    description: 'Breakdown photo URLs',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photoUrls?: string[];

  @ApiPropertyOptional({
    description: 'Customer contact info (required if not logged in via Bearer token)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CustomerContactInfoDto)
  customerInfo?: CustomerContactInfoDto;
}

import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateOrUpdateProProfileDto {
  @ApiProperty({ example: 'Clim Express Biskra', description: 'Artisan or business trading name' })
  @IsString()
  @IsNotEmpty()
  businessName: string;

  @ApiPropertyOptional({ example: 'Spécialiste froid et climatisation avec 10 ans d expérience à Biskra' })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiPropertyOptional({ example: '0661234567', description: 'Algerian contact phone number' })
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiProperty({ example: 7, description: 'Base wilaya code (e.g. 7 for Biskra)' })
  @IsInt()
  wilayaCode: number;

  @ApiProperty({ example: 1, description: 'Base commune ID (e.g. 1 for Biskra Ville)' })
  @IsInt()
  communeId: number;

  @ApiPropertyOptional({ example: 34.8517 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: 5.7280 })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 25, default: 25, description: 'Operating radius in kilometers' })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(100)
  coverageRadiusKm?: number;

  @ApiProperty({
    example: ['reparation-climatiseur'],
    description: 'List of service slugs or UUIDs offered by the artisan',
  })
  @IsArray()
  @IsString({ each: true })
  serviceSlugs: string[];

  @ApiPropertyOptional({
    example: [1, 2, 3],
    description: 'Explicit commune IDs covered by the artisan',
  })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  coverageCommuneIds?: number[];
}

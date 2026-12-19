import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterProDto {
  @ApiProperty({ example: 'Karim Benali' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName: string;

  @ApiPropertyOptional({ example: 'karim.pro@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string;

  @ApiProperty({ example: '0661234567' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phoneNumber: string;

  @ApiProperty({ example: 'Password123' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional({ example: 'ar', default: 'fr' })
  @IsOptional()
  @IsIn(['ar', 'fr', 'en'])
  languagePref?: string;

  @ApiProperty({ example: 'Clim Express Biskra' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  businessName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @ApiProperty({ example: 7 })
  @IsInt()
  wilayaCode: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  communeId: number;

  @ApiPropertyOptional({ example: 34.8517 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: 5.728 })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 25, default: 25 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(100)
  coverageRadiusKm?: number;

  @ApiProperty({ example: ['reparation-climatiseur'] })
  @IsArray()
  @IsString({ each: true })
  serviceSlugs: string[];

  @ApiPropertyOptional({ example: [1, 2, 3] })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  coverageCommuneIds?: number[];
}

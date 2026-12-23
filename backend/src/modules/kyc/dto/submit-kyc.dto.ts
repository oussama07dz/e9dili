import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SubmitKycDto {
  @ApiProperty({ example: '107050012345678901', description: 'Algerian National Identification Number (18-digit NIN)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{18}$/, { message: 'NIN must be exactly 18 digits' })
  ninNumber: string;

  @ApiProperty({
    example: '/uploads/documents/cni-front-123.jpg',
    description: 'URL of the Algerian Biometric CNI front photo',
  })
  @IsString()
  @IsNotEmpty()
  idCardFrontUrl: string;

  @ApiProperty({
    example: '/uploads/documents/cni-back-123.jpg',
    description: 'URL of the Algerian Biometric CNI back photo',
  })
  @IsString()
  @IsNotEmpty()
  idCardBackUrl: string;

  @ApiPropertyOptional({
    example: '/uploads/documents/carte-artisan-123.jpg',
    description: 'Optional Carte Artisan (CAM) or Registre de Commerce (RC)',
  })
  @IsOptional()
  @IsString()
  artisanCardUrl?: string;
}

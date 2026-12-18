import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RechargePackDto {
  @ApiProperty({
    example: 'standard_120',
    description: 'Pack ID: starter_50 (750 DZD), standard_120 (1500 DZD), or master_300 (3000 DZD)',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['starter_50', 'standard_120', 'master_300'])
  packId: string;

  @ApiProperty({
    example: 'edahabia',
    description: 'Payment method: edahabia (Carte Edahabia) or cib (Carte CIB)',
    default: 'edahabia',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['edahabia', 'cib'])
  paymentMethod: string;

  @ApiPropertyOptional({
    example: 'fr',
    description: 'UI locale for redirect URLs (ar, fr, en)',
    default: 'fr',
  })
  @IsOptional()
  @IsString()
  @IsIn(['ar', 'fr', 'en'])
  lang?: string;
}

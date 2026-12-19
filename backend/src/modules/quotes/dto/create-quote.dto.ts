import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateQuoteDto {
  @ApiProperty({ description: 'Service Request UUID' })
  @IsUUID()
  @IsNotEmpty()
  requestId: string;

  @ApiProperty({ example: 3500, description: 'Minimum estimated price in Algerian Dinars (DZD)' })
  @IsNumber()
  @Min(500)
  estimatedPriceMinDzd: number;

  @ApiPropertyOptional({ example: 5000, description: 'Maximum estimated price in Algerian Dinars (DZD)' })
  @IsOptional()
  @IsNumber()
  @Min(500)
  estimatedPriceMaxDzd?: number;

  @ApiProperty({
    example: 'Je peux intervenir demain matin avec pièces de rechange d origine et garantie 6 mois.',
    description: 'Artisan detailed message, availability, and scope of work',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message: string;

  @ApiPropertyOptional({
    example: '/api/v1/uploads/documents/<proUserId>/devis-001.pdf',
    description: 'Optional private Devis PDF URL uploaded by artisan',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  devisPdfUrl?: string;
}

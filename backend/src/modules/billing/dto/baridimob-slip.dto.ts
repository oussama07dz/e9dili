import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class BaridimobSlipDto {
  @ApiProperty({ example: 1500, description: 'Amount transferred via BaridiMob in DZD' })
  @IsNumber()
  @Min(500)
  amountDzd: number;

  @ApiProperty({
    example: 'https://avzkklypexdfmxmovbxp.supabase.co/storage/v1/object/public/eqdili-media/receipts/slip-123.jpg',
    description: 'URL of the uploaded BaridiMob or CCP receipt slip image in Supabase storage',
  })
  @IsString()
  @IsNotEmpty()
  proofImageUrl: string;

  @ApiPropertyOptional({ example: 'Virement effectué depuis mon compte RIP 00799999...' })
  @IsOptional()
  @IsString()
  notes?: string;
}

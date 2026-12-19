import { IsOptional, IsString, IsIn, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SendMessageBodyDto {
  @ApiPropertyOptional({ example: 'Bonjour, je peux passer demain à 9h.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  content?: string;

  @ApiPropertyOptional({ example: '/uploads/images/photo.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  attachmentUrl?: string;

  @ApiPropertyOptional({ enum: ['IMAGE', 'VOICE_NOTE', 'DEVIS_PDF'] })
  @IsOptional()
  @IsIn(['IMAGE', 'VOICE_NOTE', 'DEVIS_PDF'])
  attachmentType?: string;
}

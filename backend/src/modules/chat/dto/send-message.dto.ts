import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({ description: 'Chat Room UUID' })
  @IsUUID()
  @IsNotEmpty()
  roomId: string;

  @ApiPropertyOptional({ example: 'Bonjour, je suis disponible à 14h pour le diagnostic.' })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({
    example: 'https://avzkklypexdfmxmovbxp.supabase.co/storage/v1/object/public/eqdili-media/attachments/photo.jpg',
    description: 'Supabase object storage URL for photo, voice note, or Devis PDF',
  })
  @IsOptional()
  @IsString()
  attachmentUrl?: string;

  @ApiPropertyOptional({
    example: 'IMAGE',
    description: 'Attachment type: IMAGE, VOICE_NOTE, or DEVIS_PDF',
  })
  @IsOptional()
  @IsString()
  @IsIn(['IMAGE', 'VOICE_NOTE', 'DEVIS_PDF'])
  attachmentType?: string;
}

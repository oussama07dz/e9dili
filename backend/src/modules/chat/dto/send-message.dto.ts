import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({ description: 'Chat Room UUID' })
  @IsUUID()
  @IsNotEmpty()
  roomId: string;

  @ApiPropertyOptional({ example: 'Bonjour, je suis disponible à 14h pour le diagnostic.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  content?: string;

  @ApiPropertyOptional({
    example: 'https://avzkklypexdfmxmovbxp.supabase.co/storage/v1/object/public/eqdili-media/images/photo.jpg',
    description: 'Uploaded URL for image or voice note attachment',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  attachmentUrl?: string;

  @ApiPropertyOptional({
    example: 'IMAGE',
    description: 'Attachment type: IMAGE or VOICE_NOTE',
  })
  @IsOptional()
  @IsString()
  @IsIn(['IMAGE', 'VOICE_NOTE'])
  attachmentType?: string;
}

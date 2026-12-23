import { IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRoomDto {
  @ApiProperty({ description: 'Service Request UUID' })
  @IsUUID()
  @IsNotEmpty()
  requestId: string;

  @ApiPropertyOptional({
    description:
      'Pro Profile UUID. Required only when a customer retrieves an existing room; inferred automatically for artisans.',
  })
  @IsOptional()
  @IsUUID()
  proId?: string;
}

import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReviewDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000', description: 'Service Request UUID' })
  @IsUUID()
  @IsNotEmpty()
  requestId: string;

  @ApiProperty({ example: 5, description: 'Artisan rating between 1 and 5 stars' })
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional({ example: 'Service impeccable, ponctuel et travail très propre !' })
  @IsOptional()
  @IsString()
  comment?: string;
}

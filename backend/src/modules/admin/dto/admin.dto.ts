import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KycStatus } from '@prisma/client';

export class ReviewKycDto {
  @ApiProperty({ enum: [KycStatus.APPROVED, KycStatus.REJECTED] })
  @IsEnum([KycStatus.APPROVED, KycStatus.REJECTED])
  @IsNotEmpty()
  status: KycStatus;

  @ApiPropertyOptional({ example: 'Photo de CNI floue ou illisible' })
  @IsOptional()
  @IsString()
  rejectionReason?: string;
}

export enum SlipReviewAction {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

export class ReviewSlipDto {
  @ApiProperty({ enum: SlipReviewAction })
  @IsEnum(SlipReviewAction)
  @IsNotEmpty()
  action: SlipReviewAction;

  @ApiPropertyOptional({ example: 'Virement confirmé sur compte CCP' })
  @IsOptional()
  @IsString()
  notes?: string;
}

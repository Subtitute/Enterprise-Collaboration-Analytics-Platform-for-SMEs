import { IsEnum, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { DealStage } from '@app/common-dto';

/**
 * 10/12/2026: chuyen giai doan theo `stageId` (quy trinh tu cau hinh). Van nhan `stage` cu (NEW..LOST) de client cu
 * (seed, kiem thu dau-cuoi) chay duoc - gia tri cu duoc doi sang giai doan tuong ung trong quy trinh cua deal.
 */
export class UpdateDealStageDto {
  @ValidateIf((dto: UpdateDealStageDto) => !dto.stage)
  @IsUUID('4', { message: 'Giai đoạn không hợp lệ' })
  stageId?: string;

  @IsOptional()
  @IsEnum(DealStage, { message: 'Giai đoạn không hợp lệ' })
  stage?: DealStage;
}

export class ChangeDealPipelineDto {
  @IsUUID('4', { message: 'Quy trình không hợp lệ' })
  pipelineId: string;

  @IsOptional()
  @IsUUID('4', { message: 'Giai đoạn không hợp lệ' })
  stageId?: string;
}

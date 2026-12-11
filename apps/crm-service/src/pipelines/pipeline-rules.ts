import { DealStage } from '@app/common-dto';
import { PipelineStageKind } from '../entities/pipeline-stage.entity';

/** 10/12/2026: mau giai doan khi tao quy trinh - dung cho quy trinh mac dinh va doanh nghiep moi. */
export interface StageTemplate {
  name: string;
  kind: PipelineStageKind;
  probability: number;
  legacyStage: DealStage | null;
}

export const DEFAULT_PIPELINE_NAME = 'Bán hàng';

export const DEFAULT_STAGES: StageTemplate[] = [
  { name: 'Mới', kind: 'OPEN', probability: 10, legacyStage: DealStage.NEW },
  { name: 'Đã liên hệ', kind: 'OPEN', probability: 25, legacyStage: DealStage.CONTACTED },
  { name: 'Đề xuất', kind: 'OPEN', probability: 50, legacyStage: DealStage.PROPOSAL },
  { name: 'Đàm phán', kind: 'OPEN', probability: 75, legacyStage: DealStage.NEGOTIATION },
  { name: 'Thắng', kind: 'WON', probability: 100, legacyStage: DealStage.WON },
  { name: 'Thua', kind: 'LOST', probability: 0, legacyStage: DealStage.LOST },
];

/** Quy trinh moi: cac giai doan dang theo do nguoi dung dat + Thang/Thua co dinh o cuoi. */
export function newPipelineStages(open: Array<{ name: string; probability: number }>): StageTemplate[] {
  return [
    ...open.map((stage) => ({ name: stage.name.trim(), kind: 'OPEN' as const, probability: stage.probability, legacyStage: null })),
    { name: 'Thắng', kind: 'WON', probability: 100, legacyStage: null },
    { name: 'Thua', kind: 'LOST', probability: 0, legacyStage: null },
  ];
}

/** Gia tri DealStage cu luu kem deal: chot thi WON/LOST, dang theo thi theo giai doan goc (hoac NEW). */
export function legacyStageOf(stage: { kind: PipelineStageKind; legacyStage: DealStage | null }): DealStage {
  if (stage.kind === 'WON') return DealStage.WON;
  if (stage.kind === 'LOST') return DealStage.LOST;
  return stage.legacyStage ?? DealStage.NEW;
}

/**
 * Chuyen giai doan hop le: cung quy trinh, khac giai doan hien tai, va deal chua chot (Thang/Thua la diem cuoi,
 * giong DEAL_STAGE_TRANSITIONS cu).
 */
export function canMoveDeal(from: { id: string; pipelineId: string; kind: PipelineStageKind }, to: { id: string; pipelineId: string }): boolean {
  return from.kind === 'OPEN' && from.id !== to.id && from.pipelineId === to.pipelineId;
}

/** Du bao: tong gia tri x xac suat cua deal dang theo, lam tron dong. */
export function weightedValue(deals: Array<{ value: number; probability: number }>): { total: number; weighted: number } {
  let total = 0;
  let weighted = 0;
  for (const deal of deals) {
    total += deal.value;
    weighted += (deal.value * deal.probability) / 100;
  }
  return { total: Math.round(total), weighted: Math.round(weighted) };
}

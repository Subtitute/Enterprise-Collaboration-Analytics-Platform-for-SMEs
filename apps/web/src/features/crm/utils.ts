import type { BadgeVariant } from '@/components/ui/Badge';
import type { DealStage, PipelineStage } from '@/types';

export function dealStageBadgeVariant(stage: DealStage): BadgeVariant {
  switch (stage) {
    case 'WON':
      return 'success';
    case 'LOST':
      return 'danger';
    case 'NEGOTIATION':
      return 'warning';
    default:
      return 'info';
  }
}

/** Dinh dang gia tri deal thanh chuoi tien te VND (khong dung Intl.NumberFormat truc tiep o
 *  moi noi de de doi dinh dang tap trung 1 cho neu can sau nay). */
export function formatDealValue(value?: number | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(value)} VND`;
}

/** 10/12/2026: mau theo giai doan tu cau hinh - Thang/Thua co dinh, giai doan dang theo xoay vong theo thu tu. */
const OPEN_TONES = [
  { bg: 'bg-bg-subtle', text: 'text-text-tertiary', dot: 'bg-[#8A8781]' },
  { bg: 'bg-info-soft', text: 'text-info', dot: 'bg-[#1E5A8A]' },
  { bg: 'bg-accent-soft', text: 'text-accent', dot: 'bg-[#0E5E5E]' },
  { bg: 'bg-warning-soft', text: 'text-warning', dot: 'bg-[#B45309]' },
];
export function stageTone(stage: Pick<PipelineStage, 'kind' | 'sortOrder'> | null | undefined): { bg: string; text: string; dot: string } {
  if (stage?.kind === 'WON') return { bg: 'bg-success-soft', text: 'text-success', dot: 'bg-[#2F6F44]' };
  if (stage?.kind === 'LOST') return { bg: 'bg-error-soft', text: 'text-error', dot: 'bg-[#B3261E]' };
  return OPEN_TONES[(stage?.sortOrder ?? 0) % OPEN_TONES.length];
}

/** 10/12/2026: thu tu hien thi giai doan: dang theo theo sortOrder, roi Thang, Thua. */
export function orderedStages(stages: PipelineStage[]): PipelineStage[] {
  const rank = (stage: PipelineStage) => (stage.kind === 'OPEN' ? 0 : stage.kind === 'WON' ? 1 : 2);
  return [...stages].sort((a, b) => rank(a) - rank(b) || a.sortOrder - b.sortOrder);
}

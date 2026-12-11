import React from 'react';
import { Droppable } from '@hello-pangea/dnd';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { Deal, PipelineStage } from '@/types';
import { DealCard } from './DealCard';
import { formatDealValue, stageTone } from '../utils';

interface PipelineColumnProps {
  stage: PipelineStage;
  deals: Deal[];
  onDealClick: (deal: Deal) => void;
}

/**
 * Cot Kanban cua 1 giai doan.
 * 10/12/2026: giai doan tu cau hinh (ten, loai, xac suat chot) thay 6 giai doan co dinh; giai doan dang theo hien
 * xac suat va tong gia tri du bao (gia tri x xac suat) cua cot.
 */
export const PipelineColumn = React.memo(function PipelineColumn({ stage, deals, onDealClick }: PipelineColumnProps) {
  const { t } = useTranslation();
  const total = deals.reduce((sum, deal) => sum + Number(deal.value || 0), 0);
  const weighted = Math.round((total * stage.probability) / 100);

  return (
    <div className="flex w-64 min-w-[240px] 2xl:w-full shrink-0 flex-col rounded-radius-lg rounded-xl bg-[#F7F6F3] p-3">
      <div className="flex items-center gap-2 pb-1">
        <span className={cn('h-2 w-2 shrink-0 rounded-full', stageTone(stage).dot)} />
        <p className="text-[13px] font-semibold text-text-primary truncate" title={stage.name}>
          {stage.name}
        </p>
        <span className="ml-auto font-mono text-[12px] font-medium text-text-tertiary tabular-nums shrink-0">{deals.length}</span>
      </div>
      <p className="pb-2.5 text-[11px] text-text-tertiary">
        {stage.kind === 'OPEN'
          ? t('crm:kanban.columnForecast', { probability: stage.probability, weighted: formatDealValue(weighted) })
          : formatDealValue(total)}
      </p>
      <Droppable droppableId={stage.id}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={cn('flex-1 space-y-2.5 transition-colors min-h-[140px]', snapshot.isDraggingOver && 'bg-accent-soft/40 rounded-radius-sm')}
          >
            {deals.length === 0 && !snapshot.isDraggingOver ? (
              <div className="flex h-24 items-center justify-center rounded-radius-sm border border-dashed border-border-subtle text-[12px] text-text-tertiary">
                {t('crm:kanban.emptyColumn')}
              </div>
            ) : (
              deals.map((deal, index) => <DealCard key={deal.id} deal={deal} index={index} onClick={() => onDealClick(deal)} />)
            )}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
});

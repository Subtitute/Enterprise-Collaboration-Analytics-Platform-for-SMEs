import React, { useState, useEffect, useRef } from 'react';
import { DragDropContext } from '@hello-pangea/dnd';
import type { DropResult } from '@hello-pangea/dnd';
import { useTranslation } from 'react-i18next';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/Icons';
import type { Deal, SalesPipeline } from '@/types';
import { PipelineColumn } from './PipelineColumn';
import { useUpdateDealStage } from '../hooks';
import { orderedStages } from '../utils';

/**
 * Kanban pipeline ban hang (Wireframe.md muc 12) - mirror KanbanBoard.tsx (features/projects).
 * Validate chuyen giai doan hop le hoan toan o backend (DealsService.updateStage), frontend chi goi mutation va hien
 * loi qua toast neu backend tu choi (xem useUpdateDealStage).
 * 10/12/2026: cot theo giai doan cua quy trinh dang chon (tu cau hinh) thay 6 giai doan co dinh.
 */
export const DealKanbanBoard = React.memo(function DealKanbanBoard({ customerId, pipeline, deals, onDealClick }: { customerId: string; pipeline: SalesPipeline; deals: Deal[]; onDealClick: (deal: Deal) => void }) {
  const stages = orderedStages(pipeline.stages);
  const { t } = useTranslation();
  const updateStage = useUpdateDealStage(customerId);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  function checkScroll() {
    if (!scrollContainerRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
  }

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, [deals]);

  function scrollByAmount(offset: number) {
    if (!scrollContainerRef.current) return;
    scrollContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  }

  // Xử lý giữ trỏ chuột trái để kéo cuộn ngang bảng Kanban (Mouse Drag-to-scroll)
  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);

  function handleMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('[data-rfd-draggable-id]') || target.closest('input')) {
      return;
    }
    if (!scrollContainerRef.current) return;
    isMouseDownRef.current = true;
    startXRef.current = e.pageX - scrollContainerRef.current.offsetLeft;
    scrollLeftRef.current = scrollContainerRef.current.scrollLeft;
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!isMouseDownRef.current || !scrollContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollContainerRef.current.offsetLeft;
    const walk = (x - startXRef.current) * 1.2;
    scrollContainerRef.current.scrollLeft = scrollLeftRef.current - walk;
    checkScroll();
  }

  function handleMouseUpOrLeave() {
    isMouseDownRef.current = false;
  }

  const orderStorageKey = `crm_deal_order_${customerId}`;

  // Danh sach deal theo tung cot (giai doan), giu thu tu nguoi dung da keo (luu LocalStorage).
  function buildColumns(): Record<string, Deal[]> {
    const savedOrder: string[] = (() => {
      try {
        return JSON.parse(localStorage.getItem(orderStorageKey) || '[]');
      } catch {
        return [];
      }
    })();
    const result: Record<string, Deal[]> = {};
    for (const stage of stages) {
      result[stage.id] = deals
        .filter((d) => d.stageId === stage.id)
        .sort((a, b) => {
          const idxA = savedOrder.indexOf(a.id);
          const idxB = savedOrder.indexOf(b.id);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return 0;
        });
    }
    return result;
  }

  const [columns, setColumns] = useState<Record<string, Deal[]>>(buildColumns);

  // Đồng bộ lại khi danh sách deals hoặc quy trình thay đổi
  useEffect(() => {
    setColumns(buildColumns());
    checkScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deals, pipeline, orderStorageKey]);

  function handleDragEnd(result: DropResult) {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    const sourceStage = source.droppableId;
    const destStage = destination.droppableId;

    const sourceList = Array.from(columns[sourceStage] ?? []);
    const destList = sourceStage === destStage ? sourceList : Array.from(columns[destStage] ?? []);

    const [movedDeal] = sourceList.splice(source.index, 1);
    if (!movedDeal) return;

    const updatedDeal = { ...movedDeal, stageId: destStage, pipelineStage: stages.find((stage) => stage.id === destStage) ?? null };
    destList.splice(destination.index, 0, updatedDeal);

    const newColumns = {
      ...columns,
      [sourceStage]: sourceList,
      [destStage]: destList,
    };

    // Cập nhật State Cục bộ NGAY LẬP TỨC để thẻ rơi trúng đích 100% không bị nhảy vị trí
    setColumns(newColumns);

    // Lưu thứ tự hiển thị ưu tiên người dùng vào LocalStorage
    try {
      const allOrderedIds = stages.flatMap((stage) => (newColumns[stage.id] ?? []).map((d) => d.id));
      localStorage.setItem(orderStorageKey, JSON.stringify(allOrderedIds));
    } catch {
      // Bỏ qua lỗi hạn ngạch storage nếu có
    }

    // Nếu đổi sang cột khác: gọi backend cập nhật stage
    if (destStage !== sourceStage) {
      updateStage.mutate({ dealId: draggableId, stageId: destStage });
    }
  }

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="relative group/board">
        {/* Nút mũi tên cuộn sang trái */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-280)}
            className="absolute left-1 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white text-text-primary border border-border-strong hover:bg-bg-subtle transition-colors cursor-pointer"
            aria-label={t('crm:kanban.scrollLeftAriaLabel')}
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
        )}

        {/* Nút mũi tên cuộn sang phải */}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(280)}
            className="absolute right-1 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white text-text-primary border border-border-strong hover:bg-bg-subtle transition-colors cursor-pointer"
            aria-label={t('crm:kanban.scrollRightAriaLabel')}
          >
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        )}

        <div
          ref={scrollContainerRef}
          onScroll={checkScroll}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          className="flex gap-3 overflow-x-auto pb-3 pt-1 select-none cursor-grab active:cursor-grabbing scroll-smooth"
        >
          {stages.map((stage) => (
            <PipelineColumn key={stage.id} stage={stage} deals={columns[stage.id] ?? []} onDealClick={onDealClick} />
          ))}
        </div>
      </div>
    </DragDropContext>
  );
});


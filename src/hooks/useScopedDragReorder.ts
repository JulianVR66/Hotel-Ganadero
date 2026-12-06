import React, { useState } from 'react';
import { computeReorderedFullIds } from '../utils/reorder';

interface DragState {
  groupKey: string;
  draggedId: string;
  overId: string | null;
  position: 'before' | 'after' | null;
}

interface UseScopedDragReorderOptions {
  groupKey: string;
  allDisplayIds: string[];
  visibleIds: string[];
  axis?: 'vertical' | 'horizontal';
  allowInteractiveDrag?: boolean;
  onReorder: (groupKey: string, nextOrderedIds: string[]) => void;
}

const DND_MIME = 'application/x-hotel-ganadero-row';

export function useScopedDragReorder({
  groupKey,
  allDisplayIds,
  visibleIds,
  axis = 'vertical',
  allowInteractiveDrag = false,
  onReorder,
}: UseScopedDragReorderOptions) {
  const [dragState, setDragState] = useState<DragState | null>(null);
  const canDrag = visibleIds.length > 1;

  const getPosition = (
    e: React.DragEvent<HTMLElement>
  ): 'before' | 'after' => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (axis === 'horizontal') {
      return e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
    }
    return e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
  };

  const getItemDragProps = (id: string) => {
    const isDragging =
      dragState?.groupKey === groupKey && dragState.draggedId === id;
    const isOverBefore =
      dragState?.groupKey === groupKey &&
      dragState.overId === id &&
      dragState.position === 'before' &&
      dragState.draggedId !== id;
    const isOverAfter =
      dragState?.groupKey === groupKey &&
      dragState.overId === id &&
      dragState.position === 'after' &&
      dragState.draggedId !== id;

    const indicatorClassName =
      axis === 'horizontal'
        ? isDragging
          ? 'opacity-45'
          : isOverBefore
          ? 'ring-2 ring-[#2D6A4F] shadow-[inset_4px_0_0_0_#1B4332]'
          : isOverAfter
          ? 'ring-2 ring-[#2D6A4F] shadow-[inset_-4px_0_0_0_#1B4332]'
          : ''
        : isDragging
        ? 'opacity-45 bg-[#EDF7EF]'
        : isOverBefore
        ? '[&>td]:shadow-[inset_0_3px_0_0_#2D6A4F] bg-[#EDF7EF]/60'
        : isOverAfter
        ? '[&>td]:shadow-[inset_0_-3px_0_0_#2D6A4F] bg-[#EDF7EF]/60'
        : '';

    return {
      draggable: canDrag,
      indicatorClassName,
      onDragStart: (e: React.DragEvent<HTMLElement>) => {
        if (!canDrag) {
          e.preventDefault();
          return;
        }
        if (!allowInteractiveDrag) {
          const target = e.target as HTMLElement | null;
          if (
            target &&
            target.closest('button, select, input, textarea, a')
          ) {
            e.preventDefault();
            return;
          }
        }
        e.dataTransfer.effectAllowed = 'move';
        try {
          e.dataTransfer.setData(
            DND_MIME,
            JSON.stringify({ groupKey, id })
          );
          e.dataTransfer.setData('text/plain', id);
        } catch {
          // Ignorar restricciones de DataTransfer
        }
        setDragState({
          groupKey,
          draggedId: id,
          overId: null,
          position: null,
        });
      },
      onDragOver: (e: React.DragEvent<HTMLElement>) => {
        if (!dragState || dragState.groupKey !== groupKey) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (dragState.draggedId === id) {
          if (dragState.overId !== null) {
            setDragState((prev) =>
              prev ? { ...prev, overId: null, position: null } : null
            );
          }
          return;
        }
        const position = getPosition(e);
        if (dragState.overId !== id || dragState.position !== position) {
          setDragState((prev) =>
            prev ? { ...prev, overId: id, position } : null
          );
        }
      },
      onDragLeave: (e: React.DragEvent<HTMLElement>) => {
        if (!dragState || dragState.groupKey !== groupKey) return;
        const related = e.relatedTarget as Node | null;
        if (related && e.currentTarget.contains(related)) return;
        if (dragState.overId === id) {
          setDragState((prev) =>
            prev && prev.overId === id
              ? { ...prev, overId: null, position: null }
              : prev
          );
        }
      },
      onDrop: (e: React.DragEvent<HTMLElement>) => {
        if (!dragState || dragState.groupKey !== groupKey) return;
        e.preventDefault();
        e.stopPropagation();
        const position = getPosition(e);
        const nextFullIds = computeReorderedFullIds(
          allDisplayIds,
          visibleIds,
          dragState.draggedId,
          id,
          position
        );
        setDragState(null);
        const changed = nextFullIds.some(
          (itemId, idx) => itemId !== allDisplayIds[idx]
        );
        if (changed) {
          onReorder(groupKey, nextFullIds);
        }
      },
      onDragEnd: () => {
        setDragState(null);
      },
    };
  };

  return {
    canDrag,
    isDraggingAny: Boolean(dragState && dragState.groupKey === groupKey),
    getItemDragProps,
  };
}

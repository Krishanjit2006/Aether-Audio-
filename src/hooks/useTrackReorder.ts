import React, { useCallback, useEffect, useRef, useState } from 'react';

interface RowSnapshot {
  id: string;
  midY: number;
  height: number;
}

export interface TrackDragState {
  draggingId: string | null;
  fromIndex: number;
  overIndex: number;
  offsetY: number;
  itemHeight: number;
}

const IDLE_DRAG: TrackDragState = {
  draggingId: null,
  fromIndex: -1,
  overIndex: -1,
  offsetY: 0,
  itemHeight: 0,
};

interface UseTrackReorderOptions {
  enabled: boolean;
  itemCount: number;
  containerRef: React.RefObject<HTMLElement | null>;
  onReorder: (trackId: string, toIndex: number) => void;
}

export function useTrackReorder({
  enabled,
  itemCount,
  containerRef,
  onReorder,
}: UseTrackReorderOptions) {
  const [dragState, setDragState] = useState<TrackDragState>(IDLE_DRAG);
  const activeRef = useRef<{
    pointerId: number;
    trackId: string;
    startY: number;
    fromIndex: number;
    overIndex: number;
    itemHeight: number;
    rows: RowSnapshot[];
  } | null>(null);

  const finishDrag = useCallback(
    (commit: boolean) => {
      const active = activeRef.current;
      activeRef.current = null;
      setDragState(IDLE_DRAG);
      if (commit && active && active.overIndex !== active.fromIndex) {
        onReorder(active.trackId, active.overIndex);
      }
    },
    [onReorder]
  );

  useEffect(() => {
    if (!enabled && activeRef.current) {
      finishDrag(false);
    }
  }, [enabled, finishDrag]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, trackId: string, index: number) => {
      if (!enabled || itemCount <= 1) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const container = containerRef.current;
      if (!container) return;

      e.preventDefault();
      e.stopPropagation();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }

      const rowNodes = Array.from(
        container.querySelectorAll<HTMLElement>('[data-track-id]')
      );
      const rows: RowSnapshot[] = rowNodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          id: node.dataset.trackId || '',
          midY: rect.top + rect.height / 2,
          height: rect.height || 52,
        };
      });

      const draggedRow = rows[index];
      const itemHeight = (draggedRow?.height ?? 52) + 4;

      activeRef.current = {
        pointerId: e.pointerId,
        trackId,
        startY: e.clientY,
        fromIndex: index,
        overIndex: index,
        itemHeight,
        rows,
      };

      setDragState({
        draggingId: trackId,
        fromIndex: index,
        overIndex: index,
        offsetY: 0,
        itemHeight,
      });
    },
    [enabled, itemCount, containerRef]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const active = activeRef.current;
      if (!active || e.pointerId !== active.pointerId) return;

      e.preventDefault();
      const container = containerRef.current;
      let scrollDelta = 0;

      // Gentle auto-scroll when dragging close to container edges
      if (container) {
        const rect = container.getBoundingClientRect();
        const edge = 36;
        if (e.clientY < rect.top + edge) {
          const prevScroll = container.scrollTop;
          container.scrollTop = Math.max(0, prevScroll - 8);
          scrollDelta = container.scrollTop - prevScroll;
        } else if (e.clientY > rect.bottom - edge) {
          const prevScroll = container.scrollTop;
          container.scrollTop = Math.min(
            container.scrollHeight - container.clientHeight,
            prevScroll + 8
          );
          scrollDelta = container.scrollTop - prevScroll;
        }
        if (scrollDelta !== 0) {
          // Shift cached row midpoints opposite to scroll direction
          active.rows = active.rows.map((r) => ({ ...r, midY: r.midY - scrollDelta }));
          active.startY -= scrollDelta;
        }
      }

      const rawOffsetY = e.clientY - active.startY;
      const draggedMidY =
        (active.rows[active.fromIndex]?.midY ?? e.clientY) + rawOffsetY;

      let nextOver = active.fromIndex;
      if (draggedMidY < (active.rows[active.fromIndex]?.midY ?? draggedMidY)) {
        for (let i = active.fromIndex - 1; i >= 0; i--) {
          if (draggedMidY < active.rows[i].midY) {
            nextOver = i;
          } else {
            break;
          }
        }
      } else {
        for (let i = active.fromIndex + 1; i < active.rows.length; i++) {
          if (draggedMidY > active.rows[i].midY) {
            nextOver = i;
          } else {
            break;
          }
        }
      }

      active.overIndex = nextOver;
      setDragState({
        draggingId: active.trackId,
        fromIndex: active.fromIndex,
        overIndex: nextOver,
        offsetY: rawOffsetY,
        itemHeight: active.itemHeight,
      });
    },
    [containerRef]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const active = activeRef.current;
      if (!active || e.pointerId !== active.pointerId) return;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
      finishDrag(true);
    },
    [finishDrag]
  );

  const handlePointerCancel = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const active = activeRef.current;
      if (!active || e.pointerId !== active.pointerId) return;
      finishDrag(false);
    },
    [finishDrag]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, trackId: string, index: number) => {
      if (!enabled) return;
      if (e.key === 'ArrowUp' && index > 0) {
        e.preventDefault();
        onReorder(trackId, index - 1);
      } else if (e.key === 'ArrowDown' && index < itemCount - 1) {
        e.preventDefault();
        onReorder(trackId, index + 1);
      }
    },
    [enabled, itemCount, onReorder]
  );

  const getRowStyle = useCallback(
    (index: number): React.CSSProperties | undefined => {
      if (!dragState.draggingId) return undefined;
      if (index === dragState.fromIndex) {
        return {
          transform: `translate3d(0, ${dragState.offsetY}px, 0) scale(1.018)`,
          zIndex: 30,
          transition: 'box-shadow 150ms ease, border-color 150ms ease',
        };
      }
      let shift = 0;
      if (
        dragState.fromIndex < dragState.overIndex &&
        index > dragState.fromIndex &&
        index <= dragState.overIndex
      ) {
        shift = -dragState.itemHeight;
      } else if (
        dragState.fromIndex > dragState.overIndex &&
        index >= dragState.overIndex &&
        index < dragState.fromIndex
      ) {
        shift = dragState.itemHeight;
      }
      return {
        transform: shift ? `translate3d(0, ${shift}px, 0)` : 'translate3d(0, 0, 0)',
        transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
      };
    },
    [dragState]
  );

  return {
    dragState,
    getRowStyle,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handleKeyDown,
  };
}

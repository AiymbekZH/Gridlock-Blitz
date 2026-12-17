import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { Faction, GameEngine, RoutePreview } from '../core';
import { BattlefieldRenderer, InteractionOverlayState } from '../renderer/battlefieldRenderer';

export interface BattlefieldCanvasProps {
  engineRef: React.MutableRefObject<GameEngine>;
  rendererRef: React.MutableRefObject<BattlefieldRenderer>;
  interpSecRef: React.MutableRefObject<number>;
  localFaction: Faction | null;
  interactive: boolean;
  ambientMode: boolean;
  dispatchRatio: 0.5 | 1.0;
  selectedIds: Set<number>;
  onSelectedIdsChange: (next: Set<number>) => void;
  onIssueDispatch: (sourceIds: number[], targetId: number, ratio: 0.5 | 1.0) => void;
  onFpsSample?: (fps: number) => void;
}

export const BattlefieldCanvas: React.FC<BattlefieldCanvasProps> = ({
  engineRef,
  rendererRef,
  interpSecRef,
  localFaction,
  interactive,
  ambientMode,
  dispatchRatio,
  selectedIds,
  onSelectedIdsChange,
  onIssueDispatch,
  onFpsSample,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Mutable ref mirrors so high-rate rAF & pointer handlers never stutter on React re-renders
  const selectedRef = useRef<Set<number>>(selectedIds);
  selectedRef.current = selectedIds;

  const ratioRef = useRef<0.5 | 1.0>(dispatchRatio);
  ratioRef.current = dispatchRatio;

  const factionRef = useRef<Faction | null>(localFaction);
  factionRef.current = localFaction;

  const interactiveRef = useRef<boolean>(interactive);
  interactiveRef.current = interactive;

  const ambientRef = useRef<boolean>(ambientMode);
  ambientRef.current = ambientMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    rendererRef.current.updateViewport(
      Math.max(300, rect.width),
      Math.max(300, rect.height),
      ambientMode,
    );
  }, [ambientMode, rendererRef]);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    moved: boolean;
    rightButton: boolean;
    shiftHeld: boolean;
    startedOnSelectedFriendly: boolean;
    startNodeId: number | null;
    swipedCount: number;
    hoveredNodeId: number | null;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    moved: false,
    rightButton: false,
    shiftHeld: false,
    startedOnSelectedFriendly: false,
    startNodeId: null,
    swipedCount: 0,
    hoveredNodeId: null,
  });

  const lastTapRef = useRef<{
    nodeId: number;
    timeMs: number;
    dispatchedSources: number[];
  } | null>(null);

  const syncSelection = (next: Set<number>) => {
    selectedRef.current = next;
    onSelectedIdsChange(new Set(next));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, rect.width);
      const h = Math.max(300, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rendererRef.current.updateViewport(w, h, ambientRef.current);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener('resize', resize);

    let rafId = 0;
    let frames = 0;
    let fpsClock = performance.now();

    const loop = () => {
      const engine = engineRef.current;
      const renderer = rendererRef.current;
      const rect = canvas.getBoundingClientRect();
      renderer.updateViewport(rect.width, rect.height, ambientRef.current);

      // Prune any selected nodes no longer owned by localFaction
      const me = factionRef.current;
      if (me && selectedRef.current.size > 0) {
        let changed = false;
        for (const id of selectedRef.current) {
          if (!engine.nodes[id] || engine.nodes[id].owner !== me) {
            selectedRef.current.delete(id);
            changed = true;
          }
        }
        if (changed) {
          onSelectedIdsChange(new Set(selectedRef.current));
        }
      }

      const ds = dragStateRef.current;
      const effectiveRatio: 0.5 | 1.0 =
        ds.rightButton || ds.shiftHeld ? 1.0 : ratioRef.current;

      const routes: RoutePreview[] = [];
      if (
        interactiveRef.current &&
        me &&
        selectedRef.current.size > 0 &&
        ds.hoveredNodeId !== null
      ) {
        for (const srcId of selectedRef.current) {
          if (srcId === ds.hoveredNodeId) continue;
          const r = engine.resolveDispatchRoute(me, srcId, ds.hoveredNodeId);
          if (r) routes.push(r);
        }
      }

      const overlay: InteractionOverlayState = {
        localFaction: me,
        selectedIds: selectedRef.current,
        hoveredNodeId: interactiveRef.current ? ds.hoveredNodeId : null,
        isDragging: interactiveRef.current && ds.active && ds.moved,
        pointerScreen: ds.active ? { x: ds.curX, y: ds.curY } : null,
        dispatchRatio: effectiveRatio,
        routes,
      };

      renderer.render(ctx, engine, overlay, interpSecRef.current, ambientRef.current);

      frames++;
      const now = performance.now();
      if (now - fpsClock >= 650) {
        if (onFpsSample) {
          onFpsSample(Math.round((frames * 1000) / (now - fpsClock)));
        }
        frames = 0;
        fpsClock = now;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [engineRef, rendererRef, interpSecRef, onFpsSample, onSelectedIdsChange]);

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.focus({ preventScroll: true });
    } catch {
      // Safe inside cross-origin sandboxed iframes
    }
    soundEngine.unlock();
    if (!interactiveRef.current || !factionRef.current) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic or iframe pointer capture restrictions
    }
    const { x, y } = getLocalCoords(e);
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    const me = factionRef.current;

    const hit = renderer.hitTestNode(engine.nodes, x, y, 1.42);
    const rightBtn = e.button === 2;
    const shift = e.shiftKey;

    const ds = dragStateRef.current;
    ds.active = true;
    ds.pointerId = e.pointerId;
    ds.startX = x;
    ds.startY = y;
    ds.curX = x;
    ds.curY = y;
    ds.moved = false;
    ds.rightButton = rightBtn;
    ds.shiftHeld = shift;
    ds.startNodeId = hit ? hit.id : null;
    ds.hoveredNodeId = hit ? hit.id : null;
    ds.swipedCount = 0;
    ds.startedOnSelectedFriendly = Boolean(hit && hit.owner === me && selectedRef.current.has(hit.id));

    // If right-clicking a target while already holding a selection, keep selection ready for 100% surge
    if (rightBtn && selectedRef.current.size > 0 && hit && !selectedRef.current.has(hit.id)) {
      return;
    }

    if (hit && hit.owner === me) {
      if (shift) {
        const next = new Set(selectedRef.current);
        next.add(hit.id);
        syncSelection(next);
        soundEngine.playSelect(next.size);
      } else if (!selectedRef.current.has(hit.id)) {
        // Wait: if we already have other friendly nodes selected and tap a friendly node,
        // it might be either starting a new drag OR reinforcing that friendly node on tap-release!
        // If user starts dragging, we'll treat it as new selection; if already empty, select immediately!
        if (selectedRef.current.size === 0) {
          const next = new Set([hit.id]);
          syncSelection(next);
          soundEngine.playSelect(1);
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactiveRef.current || !factionRef.current) return;
    const { x, y } = getLocalCoords(e);
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    const me = factionRef.current;
    const ds = dragStateRef.current;

    const hit = renderer.hitTestNode(engine.nodes, x, y, ds.active ? 1.52 : 1.32);
    ds.hoveredNodeId = hit ? hit.id : null;

    if (!ds.active || ds.pointerId !== e.pointerId) return;

    ds.curX = x;
    ds.curY = y;
    ds.shiftHeld = e.shiftKey;

    if (!ds.moved && Math.hypot(x - ds.startX, y - ds.startY) > 9) {
      ds.moved = true;
      // If drag began on an unselected friendly node, start fresh multi-select swipe from it
      if (ds.startNodeId !== null) {
        const startNode = engine.nodes[ds.startNodeId];
        if (startNode && startNode.owner === me && !ds.startedOnSelectedFriendly && !ds.shiftHeld) {
          const next = new Set([startNode.id]);
          syncSelection(next);
          soundEngine.playSelect(1);
        }
      } else if (!ds.shiftHeld) {
        // Drag started on empty canvas: clear old selection so lasso swipe starts clean
        syncSelection(new Set());
      }
    }

    // Multi-select swipe: collect friendly nodes swept over during drag
    if (ds.moved) {
      const swipeHit = renderer.hitTestNode(engine.nodes, x, y, 1.25);
      if (swipeHit && swipeHit.owner === me && !selectedRef.current.has(swipeHit.id)) {
        const next = new Set(selectedRef.current);
        next.add(swipeHit.id);
        ds.swipedCount++;
        syncSelection(next);
        soundEngine.playSelect(next.size);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactiveRef.current || !factionRef.current) return;
    const ds = dragStateRef.current;
    if (!ds.active || ds.pointerId !== e.pointerId) return;

    const { x, y } = getLocalCoords(e);
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    const me = factionRef.current;

    const targetHit = renderer.hitTestNode(engine.nodes, x, y, 1.55);
    const nowMs = performance.now();
    const forceSurge = ds.rightButton || e.shiftKey || ratioRef.current >= 0.95;

    if (ds.moved) {
      // Drag-and-drop release onto a target node
      if (targetHit && selectedRef.current.size > 0) {
        const sources = Array.from(selectedRef.current).filter((id) => id !== targetHit.id);
        if (sources.length > 0) {
          onIssueDispatch(sources, targetHit.id, forceSurge ? 1.0 : 0.5);
          lastTapRef.current = {
            nodeId: targetHit.id,
            timeMs: nowMs,
            dispatchedSources: sources,
          };
          // Keep target unselected; clear spent selection for crisp one-gesture flow
          syncSelection(new Set());
        }
      }
    } else {
      // Crisp tap / click (no drag)
      if (!targetHit) {
        syncSelection(new Set());
      } else {
        const prevTap = lastTapRef.current;
        const isDoubleTap = Boolean(
          prevTap && prevTap.nodeId === targetHit.id && nowMs - prevTap.timeMs < 380,
        );

        if (isDoubleTap && prevTap && prevTap.dispatchedSources.length > 0) {
          // Double-tap on target triggers immediate 100% Blitz Surge follow-up!
          onIssueDispatch(prevTap.dispatchedSources, targetHit.id, 1.0);
          lastTapRef.current = null;
          syncSelection(new Set());
        } else if (
          selectedRef.current.size > 0 &&
          (!selectedRef.current.has(targetHit.id) || (ds.rightButton && selectedRef.current.size > 1))
        ) {
          // Tap target while holding selection -> dispatch!
          const sources = Array.from(selectedRef.current).filter((id) => id !== targetHit.id);
          if (sources.length > 0) {
            onIssueDispatch(sources, targetHit.id, forceSurge ? 1.0 : 0.5);
            lastTapRef.current = {
              nodeId: targetHit.id,
              timeMs: nowMs,
              dispatchedSources: sources,
            };
            if (!e.shiftKey) {
              syncSelection(new Set());
            }
          }
        } else if (targetHit.owner === me) {
          if (isDoubleTap) {
            // Double-tap friendly node selects ALL friendly nodes!
            const allFriendly = new Set(
              engine.nodes.filter((n) => n.owner === me).map((n) => n.id),
            );
            syncSelection(allFriendly);
            soundEngine.playSelect(allFriendly.size);
            lastTapRef.current = null;
          } else {
            const next = e.shiftKey ? new Set(selectedRef.current) : new Set<number>();
            next.add(targetHit.id);
            syncSelection(next);
            soundEngine.playSelect(next.size);
            lastTapRef.current = {
              nodeId: targetHit.id,
              timeMs: nowMs,
              dispatchedSources: [],
            };
          }
        }
      }
    }

    ds.active = false;
    ds.pointerId = null;
    ds.moved = false;
    ds.rightButton = false;
  };

  return (
    <canvas
      ref={canvasRef}
      tabIndex={-1}
      className="battlefield-canvas"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragStateRef.current.active = false;
        dragStateRef.current.pointerId = null;
      }}
    />
  );
};

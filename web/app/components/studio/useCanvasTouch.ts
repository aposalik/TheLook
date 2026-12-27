"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  clampView,
  dragGarment,
  measurePinch,
  pinchGarment,
  pinchView,
  resizeGarment,
  swipeDirection,
  type CanvasView,
  type Pinch,
  type Point,
} from "@/lib/studio/gestures";
import type { NodeTransform, StudioNode } from "@/lib/studio/editor";

/** Movement below this is still a tap. */
const TAP_SLOP = 6;

export type GarmentDraft = { id: string; transform: NodeTransform };

type Gesture =
  | { kind: "press"; start: Point; tapped: string | null; dragged: StudioNode | null; resize: boolean }
  | { kind: "move" | "resize"; start: Point; id: string; origin: NodeTransform }
  | { kind: "pan"; start: Point; view: CanvasView }
  | { kind: "swipe"; start: Point }
  | { kind: "pinch-garment"; start: Pinch; id: string; origin: NodeTransform }
  | { kind: "pinch-view"; start: Pinch; view: CanvasView }
  /** The finger left over after a pinch does nothing, or the garment would jump to it. */
  | { kind: "done" };

type Options = {
  enabled: boolean;
  nodes: StudioNode[];
  selectedNodeId: string | null;
  view: CanvasView;
  onViewChange?: (view: CanvasView) => void;
  onSwipe?: (direction: -1 | 1) => void;
  onSelect: (id: string | null) => void;
  onTransform: (id: string, transform: NodeTransform) => void;
};

function transformOf({ x, y, width, height, rotation }: NodeTransform): NodeTransform {
  return { x, y, width, height, rotation };
}

/**
 * Touch gestures for the phone canvas. The handlers run in the capture phase and stop there, so the
 * mouse handlers on each garment never see a finger and stay exactly as they are on desktop.
 *
 * One finger: tap selects, drag moves a garment, and on empty canvas pans (zoomed) or swipes (not zoomed).
 * Two fingers: scale and turn the selected garment when one of them is on it, otherwise zoom the canvas.
 */
export function useCanvasTouch({ enabled, nodes, selectedNodeId, view, onViewChange, onSwipe, onSelect, onTransform }: Options) {
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef<Gesture | null>(null);
  const draftRef = useRef<GarmentDraft | null>(null);
  const [draft, setDraft] = useState<GarmentDraft | null>(null);

  function updateDraft(next: GarmentDraft | null) {
    draftRef.current = next;
    setDraft(next);
  }

  function commitDraft() {
    const current = draftRef.current;
    if (!current) return;
    onTransform(current.id, current.transform);
    updateDraft(null);
  }

  /** Garments overlap a lot, so the selected one wins even when another is drawn over it. */
  function garmentAt({ x, y }: Point, root: Element): StudioNode | null {
    const ids = document.elementsFromPoint(x, y).flatMap((element) => {
      const id = root.contains(element) ? element.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId : undefined;
      return id ? [id] : [];
    });
    const id = ids.find((candidate) => candidate === selectedNodeId) ?? ids[0];
    return nodes.find((node) => node.id === id) ?? null;
  }

  function frameOf(root: Element): DOMRect {
    return root.querySelector("[data-studio-frame]")!.getBoundingClientRect();
  }

  function beginPinch(root: Element) {
    const [a, b] = [...pointersRef.current.values()] as [Point, Point];
    const start = measurePinch(a, b);
    const moving = draftRef.current;
    const selected = nodes.find((node) => node.id === selectedNodeId);
    if (moving) {
      gestureRef.current = { kind: "pinch-garment", start, id: moving.id, origin: moving.transform };
    } else if (selected && !selected.locked && [a, b].some((point) => garmentAt(point, root)?.id === selected.id)) {
      gestureRef.current = { kind: "pinch-garment", start, id: selected.id, origin: transformOf(selected) };
    } else {
      gestureRef.current = { kind: "pinch-view", start, view };
    }
  }

  function onPointerDownCapture(event: ReactPointerEvent<HTMLElement>) {
    const target = event.target as Element;
    if (event.pointerType === "mouse" || target.closest('[role="separator"]')) return;
    event.stopPropagation();
    if (pointersRef.current.size >= 2) return;
    // Captured here rather than on the garment, which can leave the page in the middle of a gesture.
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, point);
    if (pointersRef.current.size === 2) {
      beginPinch(event.currentTarget);
      return;
    }
    const resize = Boolean(target.closest("[data-resize-handle]"));
    gestureRef.current = {
      kind: "press",
      start: point,
      tapped: target.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId ?? null,
      dragged: resize ? nodes.find((node) => node.id === selectedNodeId) ?? null : garmentAt(point, event.currentTarget),
      resize,
    };
  }

  function onPointerMoveCapture(event: ReactPointerEvent<HTMLElement>) {
    if (!pointersRef.current.has(event.pointerId)) return;
    event.stopPropagation();
    const point = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, point);

    let gesture = gestureRef.current;
    if (!gesture || gesture.kind === "done") return;
    const frame = frameOf(event.currentTarget);
    const artboard = { width: frame.width * view.scale, height: frame.height * view.scale };

    if (gesture.kind === "press") {
      const { start, dragged, resize } = gesture;
      if (Math.hypot(point.x - start.x, point.y - start.y) < TAP_SLOP) return;
      if (dragged && !dragged.locked) {
        if (dragged.id !== selectedNodeId) onSelect(dragged.id);
        gesture = { kind: resize ? "resize" : "move", start, id: dragged.id, origin: transformOf(dragged) };
      } else {
        gesture = view.scale > 1 ? { kind: "pan", start, view } : { kind: "swipe", start };
      }
      gestureRef.current = gesture;
    }

    switch (gesture.kind) {
      case "move":
      case "resize": {
        const dx = (point.x - gesture.start.x) / artboard.width;
        const dy = (point.y - gesture.start.y) / artboard.height;
        const transform = (gesture.kind === "move" ? dragGarment : resizeGarment)(gesture.origin, dx, dy);
        updateDraft({ id: gesture.id, transform });
        break;
      }
      case "pan":
        onViewChange?.(clampView({
          scale: gesture.view.scale,
          x: gesture.view.x + (point.x - gesture.start.x) / frame.width,
          y: gesture.view.y + (point.y - gesture.start.y) / frame.height,
        }));
        break;
      case "pinch-garment":
      case "pinch-view": {
        const [a, b] = [...pointersRef.current.values()] as [Point, Point];
        const now = measurePinch(a, b);
        if (gesture.kind === "pinch-view") onViewChange?.(pinchView(gesture.view, gesture.start, now, frame));
        else updateDraft({ id: gesture.id, transform: pinchGarment(gesture.origin, gesture.start, now, artboard) });
        break;
      }
    }
  }

  function endPointer(event: ReactPointerEvent<HTMLElement>, cancelled: boolean) {
    if (!pointersRef.current.delete(event.pointerId)) return;
    event.stopPropagation();
    const gesture = gestureRef.current;
    if (pointersRef.current.size) {
      commitDraft();
      gestureRef.current = { kind: "done" };
      return;
    }
    gestureRef.current = null;
    // A gesture the system interrupts keeps what is on screen; it is one Undo away.
    commitDraft();
    if (cancelled || !gesture) return;
    if (gesture.kind === "press" && !gesture.resize) onSelect(gesture.tapped);
    if (gesture.kind === "swipe") {
      const direction = swipeDirection(event.clientX - gesture.start.x, event.clientY - gesture.start.y);
      if (direction) onSwipe?.(direction);
    }
  }

  return {
    draft,
    handlers: enabled ? {
      onPointerDownCapture,
      onPointerMoveCapture,
      onPointerUpCapture: (event: ReactPointerEvent<HTMLElement>) => endPointer(event, false),
      onPointerCancelCapture: (event: ReactPointerEvent<HTMLElement>) => endPointer(event, true),
    } : undefined,
  };
}

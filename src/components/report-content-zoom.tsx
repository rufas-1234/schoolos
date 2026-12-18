"use client";

import { useEffect, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  clampReportZoom,
  getPinchReportZoom,
  MAX_REPORT_ZOOM,
  MIN_REPORT_ZOOM,
} from "@/lib/report-content-zoom";

type Point = { x: number; y: number };
type Tap = Point & { time: number; target: HTMLElement };

function distance(first: Point, second: Point) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function midpoint(first: Point, second: Point): Point {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

function reportTarget(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element
    ? target.closest<HTMLElement>(".print-report-content")
    : null;
}

function isInteractiveTarget(target: EventTarget | null) {
  return target instanceof Element &&
    Boolean(target.closest("a, button, input, select, textarea, [role='button']"));
}

export function ReportContentZoom() {
  const [activeTarget, setActiveTarget] = useState<HTMLElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const pointers = new Map<number, Point>();
    let target: HTMLElement | null = null;
    let currentScale = 1;
    let translateX = 0;
    let translateY = 0;
    let pinchStartDistance = 0;
    let pinchStartScale = 1;
    let pinchStartTranslate = { x: 0, y: 0 };
    let pinchStartMidpoint = { x: 0, y: 0 };
    let lastPointer = { x: 0, y: 0 };
    let lastTap: Tap | null = null;
    let lastTouchZoomAt = 0;

    function applyZoom(nextScale: number, x = translateX, y = translateY) {
      if (!target) return;
      currentScale = clampReportZoom(nextScale);
      translateX = currentScale === MIN_REPORT_ZOOM ? 0 : x;
      translateY = currentScale === MIN_REPORT_ZOOM ? 0 : y;

      if (currentScale === MIN_REPORT_ZOOM) {
        target.style.removeProperty("transform");
        target.style.removeProperty("transform-origin");
        delete target.dataset.contentZoomActive;
        setActiveTarget(null);
      } else {
        target.style.transformOrigin = "0 0";
        target.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${currentScale})`;
        target.dataset.contentZoomActive = "true";
        setActiveTarget(target);
      }
      setScale(currentScale);
    }

    function onPointerDown(event: PointerEvent) {
      if (event.pointerType !== "touch") return;
      const report = reportTarget(event.target);
      if (!report || isInteractiveTarget(event.target)) return;
      if (target && target !== report && pointers.size > 0) return;
      if (target && target !== report && currentScale > 1) applyZoom(1, 0, 0);

      target = report;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      lastPointer = { x: event.clientX, y: event.clientY };

      if (pointers.size === 2) {
        const [first, second] = Array.from(pointers.values());
        pinchStartDistance = distance(first, second);
        pinchStartScale = currentScale;
        pinchStartTranslate = { x: translateX, y: translateY };
        pinchStartMidpoint = midpoint(first, second);
      }
    }

    function onPointerMove(event: PointerEvent) {
      const previous = pointers.get(event.pointerId);
      if (!previous || !target) return;
      const current = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, current);

      if (pointers.size >= 2 && pinchStartDistance > 0) {
        event.preventDefault();
        const [first, second] = Array.from(pointers.values());
        const nextScale = getPinchReportZoom(
          pinchStartScale,
          pinchStartDistance,
          distance(first, second),
        );
        const center = midpoint(first, second);
        const localCenterX = (pinchStartMidpoint.x - pinchStartTranslate.x) / pinchStartScale;
        const localCenterY = (pinchStartMidpoint.y - pinchStartTranslate.y) / pinchStartScale;
        applyZoom(
          nextScale,
          center.x - localCenterX * nextScale,
          center.y - localCenterY * nextScale,
        );
      } else if (currentScale > MIN_REPORT_ZOOM) {
        event.preventDefault();
        applyZoom(
          currentScale,
          translateX + current.x - previous.x,
          translateY + current.y - previous.y,
        );
      }

      lastPointer = current;
    }

    function onPointerUp(event: PointerEvent) {
      if (!pointers.has(event.pointerId)) return;
      const point = pointers.get(event.pointerId) ?? lastPointer;
      const tappedTarget = target;
      const wasSingleTap = pointers.size === 1 && pinchStartDistance === 0;
      pointers.delete(event.pointerId);
      pinchStartDistance = 0;

      if (wasSingleTap && tappedTarget) {
        const now = performance.now();
        if (
          lastTap &&
          lastTap.target === tappedTarget &&
          now - lastTap.time < 320 &&
          distance(lastTap, point) < 28
        ) {
          applyZoom(
            currentScale === MIN_REPORT_ZOOM ? 2 : MIN_REPORT_ZOOM,
            0,
            0,
          );
          lastTouchZoomAt = now;
          lastTap = null;
        } else if (currentScale === MIN_REPORT_ZOOM) {
          lastTap = { ...point, time: now, target: tappedTarget };
        } else {
          lastTap = null;
        }
      }

      if (pointers.size === 0 && currentScale === 1) target = null;
    }

    function onDoubleClick(event: MouseEvent) {
      if (performance.now() - lastTouchZoomAt < 500) return;
      const report = reportTarget(event.target);
      if (!report || isInteractiveTarget(event.target)) return;
      if (target && target !== report && currentScale > MIN_REPORT_ZOOM) {
        applyZoom(MIN_REPORT_ZOOM, 0, 0);
      }
      target = report;
      applyZoom(
        currentScale === MIN_REPORT_ZOOM ? 2 : MIN_REPORT_ZOOM,
        0,
        0,
      );
    }

    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey) return;
      const report = reportTarget(event.target);
      if (!report || isInteractiveTarget(event.target)) return;
      event.preventDefault();
      if (target && target !== report && currentScale > MIN_REPORT_ZOOM) {
        applyZoom(MIN_REPORT_ZOOM, 0, 0);
      }
      target = report;
      applyZoom(currentScale + (event.deltaY < 0 ? 0.1 : -0.1));
    }

    function onZoomStep(event: Event) {
      const amount = (event as CustomEvent<{ amount: number }>).detail?.amount;
      if (typeof amount === "number") applyZoom(currentScale + amount);
    }

    function onZoomReset() {
      applyZoom(1, 0, 0);
      target = null;
    }

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: false });
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointercancel", onPointerUp, true);
    document.addEventListener("dblclick", onDoubleClick, true);
    document.addEventListener("wheel", onWheel, { capture: true, passive: false });
    document.addEventListener("report-content-zoom-step", onZoomStep);
    document.addEventListener("report-content-zoom-reset", onZoomReset);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("pointercancel", onPointerUp, true);
      document.removeEventListener("dblclick", onDoubleClick, true);
      document.removeEventListener("wheel", onWheel, true);
      document.removeEventListener("report-content-zoom-step", onZoomStep);
      document.removeEventListener("report-content-zoom-reset", onZoomReset);
      if (target) {
        target.style.removeProperty("transform");
        target.style.removeProperty("transform-origin");
        delete target.dataset.contentZoomActive;
      }
    };
  }, []);

  if (!activeTarget || scale <= MIN_REPORT_ZOOM) return null;

  function changeScale(amount: number) {
    document.dispatchEvent(new CustomEvent("report-content-zoom-step", { detail: { amount } }));
  }

  function resetZoom() {
    document.dispatchEvent(new Event("report-content-zoom-reset"));
  }

  return (
    <div className="print:hidden fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-[45] flex items-center gap-1 rounded-xl border border-slate-300 bg-white/95 p-1.5 text-slate-800 shadow-xl backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 lg:bottom-4">
      <button type="button" aria-label="Zoom out report" onClick={() => changeScale(-0.25)} disabled={scale <= MIN_REPORT_ZOOM} className="rounded-lg p-2 disabled:opacity-40">
        <Minus size={18} aria-hidden="true" />
      </button>
      <span className="min-w-12 text-center text-xs font-semibold" aria-live="polite">{Math.round(scale * 100)}%</span>
      <button type="button" aria-label="Zoom in report" onClick={() => changeScale(0.25)} disabled={scale >= MAX_REPORT_ZOOM} className="rounded-lg p-2 disabled:opacity-40">
        <Plus size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Reset report zoom" onClick={resetZoom} className="rounded-lg p-2">
        <RotateCcw size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

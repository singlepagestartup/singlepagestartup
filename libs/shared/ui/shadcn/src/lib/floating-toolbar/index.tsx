"use client";

import { GripVertical } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Fractions of the available travel keep the same edge on resize. */
export interface IToolbarPosition {
  x: number;
  y: number;
}

interface IDrag extends IToolbarPosition {
  pointerId: number;
}

interface IProps {
  label: string;
  language: string;
  children: ReactNode;
  initialPosition?: IToolbarPosition;
  onPositionChange?: (point?: IToolbarPosition) => void;
}

const inset = 12;
// Leave space above the corner controls when the toolbar cannot fit between them.
const cornerSpace = 80;

function bounds(bar: HTMLElement) {
  const viewport = window.visualViewport;
  const width =
    (viewport?.width ??
      (document.documentElement.clientWidth || window.innerWidth)) -
    bar.offsetWidth;
  const height = (viewport?.height ?? window.innerHeight) - bar.offsetHeight;
  return {
    left: (viewport?.offsetLeft ?? 0) + Math.max(0, Math.min(inset, width / 2)),
    top: (viewport?.offsetTop ?? 0) + Math.max(0, Math.min(inset, height / 2)),
    dx: Math.max(0, width - inset * 2),
    dy: Math.max(0, height - inset * 2),
    lift: width < cornerSpace * 2 ? cornerSpace - inset : 0,
  };
}

export function FloatingToolbar({
  label,
  language,
  children,
  initialPosition,
  onPositionChange,
}: IProps) {
  const toolbar = useRef<HTMLElement>(null);
  const position = useRef(initialPosition);
  const drag = useRef<IDrag | null>(null);
  const ru = language === "ru";
  const instructions = ru
    ? "Перетащите панель или используйте стрелки. Дважды нажмите на ручку или нажмите Home, чтобы вернуть панель вниз по центру."
    : "Drag or use arrow keys to move. Double-click or press Home to return to the bottom center.";

  function place(point?: IToolbarPosition) {
    const bar = toolbar.current;
    if (!bar) return;
    const { left, top, dx, dy, lift } = bounds(bar);
    if (point) {
      position.current = {
        x: dx
          ? Math.min(1, Math.max(0, (point.x - left) / dx))
          : (position.current?.x ?? 0.5),
        y: dy
          ? Math.min(1, Math.max(0, (point.y - top) / dy))
          : (position.current?.y ?? 1),
      };
    }
    const offsetX = (position.current?.x ?? 0.5) * dx;
    const offsetY = position.current
      ? position.current.y * dy
      : Math.max(0, dy - lift);
    bar.style.transform = `translate(${left + offsetX}px, ${top + offsetY}px)`;
  }

  function reset() {
    drag.current = null;
    position.current = undefined;
    place();
    onPositionChange?.();
  }

  useLayoutEffect(() => {
    const layout = () => place();
    layout();
    const resize = new ResizeObserver(layout);
    resize.observe(toolbar.current!);
    const viewport = window.visualViewport;
    window.addEventListener("resize", layout);
    viewport?.addEventListener("resize", layout);
    viewport?.addEventListener("scroll", layout);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", layout);
      viewport?.removeEventListener("resize", layout);
      viewport?.removeEventListener("scroll", layout);
    };
  }, []);

  return (
    <nav
      ref={toolbar}
      data-floating-toolbar=""
      aria-label={label}
      className="fixed left-0 top-0 z-40 flex w-max max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-full border border-border bg-background p-1 text-sm font-medium text-foreground shadow-lg"
    >
      <button
        type="button"
        className="flex size-9 shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={ru ? "Переместить панель" : "Move toolbar"}
        aria-description={instructions}
        title={instructions}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || drag.current) return;
          const box = toolbar.current!.getBoundingClientRect();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            pointerId: event.pointerId,
            x: event.clientX - box.left,
            y: event.clientY - box.top,
          };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start || start.pointerId !== event.pointerId) return;
          place({ x: event.clientX - start.x, y: event.clientY - start.y });
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.pointerId !== event.pointerId) return;
          drag.current = null;
          onPositionChange?.(position.current);
        }}
        onDoubleClick={reset}
        onClick={(event) => {
          if (!event.detail) reset();
        }}
        onKeyDown={(event) => {
          if (event.key === "Home") {
            event.preventDefault();
            reset();
            return;
          }
          const step = event.shiftKey ? 40 : 10;
          const box = toolbar.current!.getBoundingClientRect();
          const point = { x: box.left, y: box.top };
          switch (event.key) {
            case "ArrowLeft":
              point.x -= step;
              break;
            case "ArrowRight":
              point.x += step;
              break;
            case "ArrowUp":
              point.y -= step;
              break;
            case "ArrowDown":
              point.y += step;
              break;
            default:
              return;
          }
          event.preventDefault();
          place(point);
          onPositionChange?.(position.current);
        }}
      >
        <GripVertical className="size-4" aria-hidden="true" />
      </button>
      {children}
    </nav>
  );
}

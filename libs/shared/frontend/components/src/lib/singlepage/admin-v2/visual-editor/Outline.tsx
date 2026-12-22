"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

interface IOutlineProps {
  box: HTMLElement;
  children: ReactNode;
}

/** Keep geometry outside the page's layout and out of React's scroll render path. */
export function Outline({ box, children }: IOutlineProps) {
  const frame = useRef<SVGSVGElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const svg = frame.current;
    const bar = dock.current;
    if (!svg || !bar) return;
    let scheduled = 0;
    function place() {
      scheduled = 0;
      if (!svg || !bar) return;
      const rect = box.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const radius = parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0;
      const x = Math.max(2, rect.left - 3),
        y = rect.top - 3;
      const w = Math.max(0, Math.min(width - 2, rect.right + 3) - x),
        h = rect.height + 6;
      svg.setAttribute("width", String(w));
      svg.setAttribute("height", String(h));
      svg.style.transform = "translate(" + x + "px," + y + "px)";
      for (const path of svg.querySelectorAll("rect"))
        path.setAttribute("rx", String(Math.min(w / 2, h / 2, radius + 4)));
      bar.hidden =
        rect.bottom <= 0 ||
        rect.top >= height ||
        rect.right <= 0 ||
        rect.left >= width;
      if (bar.hidden) return;
      const { offsetWidth: bw, offsetHeight: bh } = bar;
      const left = Math.max(6, Math.min(width - bw - 6, rect.right - bw));
      const top = Math.max(
        6,
        Math.min(
          height - bh - 6,
          rect.bottom - bh,
          rect.top - (rect.height < bh * 2 ? bh : bh / 2),
        ),
      );
      bar.style.transform = "translate(" + left + "px," + top + "px)";
    }
    function schedule() {
      if (!scheduled) scheduled = requestAnimationFrame(place);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(box);
    observer.observe(bar);
    observer.observe(document.body);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    place();
    return () => {
      cancelAnimationFrame(scheduled);
      observer.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [box]);
  return (
    <>
      <svg
        aria-hidden="true"
        ref={frame}
        className="pointer-events-none fixed left-0 top-0 z-30 overflow-visible fill-none"
        strokeDasharray="9 6"
        strokeLinecap="round"
      >
        <rect
          width="100%"
          height="100%"
          strokeWidth="4"
          className="stroke-editor-edge"
        />
        <rect
          width="100%"
          height="100%"
          strokeWidth="2"
          className="stroke-editor-outline"
        />
      </svg>
      <div ref={dock} className="fixed left-0 top-0 z-40 w-max max-w-full">
        {children}
      </div>
    </>
  );
}

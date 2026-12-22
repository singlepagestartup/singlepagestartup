import { useEffect, useId, useRef, useState } from "react";
import { ReadyState } from "react-use-websocket";
import type { IConnectionStatusProps } from "../interface";

const labels = {
  ru: {
    name: "Состояние подключения",
    online: "Обновления в реальном времени активны",
    reconnecting: "Восстанавливаем подключение",
    delayed: "Обновления приходят с задержкой",
    unavailable: "Обновления в реальном времени недоступны",
  },
  en: {
    name: "Connection status",
    online: "Real-time updates are active",
    reconnecting: "Reconnecting to live updates",
    delayed: "Real-time updates are delayed",
    unavailable: "Real-time updates are unavailable",
  },
};

export function ConnectionStatus({
  language,
  readyState,
  delayed,
}: IConnectionStatusProps) {
  const connected = readyState === ReadyState.OPEN;
  const trigger = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !trigger.current?.contains(event.target)
      )
        setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (connected) {
      setUnavailable(false);
      return;
    }
    const timer = setTimeout(() => setUnavailable(true), 5000);
    return () => clearTimeout(timer);
  }, [connected]);

  const problem = readyState === ReadyState.CLOSED || delayed || unavailable;
  useEffect(() => {
    if (problem) {
      setVisible(true);
      return;
    }
    if (!connected || !visible) return;
    const timer = setTimeout(() => {
      setOpen(false);
      setVisible(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, [connected, problem, visible]);

  if (!visible) return null;

  const messages = language === "ru" ? labels.ru : labels.en;
  const status = connected
    ? delayed
      ? "delayed"
      : "online"
    : unavailable
      ? "unavailable"
      : "reconnecting";
  const { dot, halo } =
    status === "online"
      ? { dot: "bg-lime-500", halo: "bg-lime-200 motion-safe:animate-pulse" }
      : status === "unavailable"
        ? { dot: "bg-red-500", halo: "bg-red-200" }
        : { dot: "bg-yellow-500", halo: "bg-yellow-200" };

  return (
    <div
      data-variant="revalidation"
      data-connection={connected ? "online" : "reconnecting"}
      data-open={open}
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-45
        sm:right-6 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))]
        [body:has([data-variant=content-consultant])_&]:mb-17
        max-md:[body:has([data-floating-toolbar])_&]:mb-17
        max-[384px]:[body:has([data-floating-toolbar])_&]:-translate-y-14
        grid min-h-9 w-9 grid-rows-[0fr] rounded-[1.125rem] bg-background py-2
        text-foreground shadow-sm ring-1 ring-border ring-inset
        [--status-width:min(250px,calc(100vw-2rem))]
        data-[open=true]:w-(--status-width) data-[open=true]:grid-rows-[1fr]
        motion-safe:transition-[width,grid-template-rows] motion-safe:duration-300 motion-safe:ease-out"
    >
      <span role="status" className="sr-only">
        {messages[status]}
      </span>
      <button
        ref={trigger}
        type="button"
        aria-label={messages.name}
        aria-describedby={open ? tooltipId : undefined}
        className="absolute inset-0 flex items-start rounded-[inherit] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch") setOpen(false);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => setOpen((visible) => !visible)}
      >
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center"
        >
          <span
            className={`col-start-1 row-start-1 size-6 rounded-full ${halo}`}
          />
          <span
            className={`z-10 col-start-1 row-start-1 size-4 rounded-full ${dot}`}
          />
        </span>
      </button>
      <span
        aria-hidden={!open}
        className="pointer-events-none min-h-0 min-w-0 overflow-hidden opacity-100 aria-hidden:opacity-0 motion-safe:transition-opacity motion-safe:duration-150"
      >
        <span
          id={tooltipId}
          role="tooltip"
          className="block w-(--status-width) pr-3.5 pl-9 text-sm font-medium leading-5 whitespace-normal wrap-anywhere"
        >
          {messages[status]}
        </span>
      </span>
    </div>
  );
}

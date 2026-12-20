"use client";

import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  AUTHENTICATION_STORAGE_EVENT,
  readAuthenticationTokens,
} from "@sps/rbac/models/subject/sdk/client";
import {
  FloatingToolbar,
  type IToolbarPosition,
} from "@sps/shared-ui-shadcn/floating-toolbar";

const storageKey = "sps.host.admin-toolbar";

function subscribe(sync: () => void) {
  window.addEventListener(AUTHENTICATION_STORAGE_EVENT, sync);
  window.addEventListener("storage", sync);
  window.addEventListener("focus", sync);
  return () => {
    window.removeEventListener(AUTHENTICATION_STORAGE_EVENT, sync);
    window.removeEventListener("storage", sync);
    window.removeEventListener("focus", sync);
  };
}

function browserSession() {
  return readAuthenticationTokens().sessionId;
}

function restore(sessionId?: string): IToolbarPosition | undefined {
  if (!sessionId) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (
      saved?.sessionId === sessionId &&
      Number.isFinite(saved.x) &&
      saved.x >= 0 &&
      saved.x <= 1 &&
      Number.isFinite(saved.y) &&
      saved.y >= 0 &&
      saved.y <= 1
    ) {
      return { x: saved.x, y: saved.y };
    }
  } catch {
    // The toolbar still works when browser storage is unavailable.
  }
  return undefined;
}

interface IProps {
  language: string;
  children: ReactNode;
}

export function AdminToolbar({ language, children }: IProps) {
  const sessionId = useSyncExternalStore(
    subscribe,
    browserSession,
    () => undefined,
  );
  const initialPosition = useMemo(() => restore(sessionId), [sessionId]);

  function save(point?: IToolbarPosition) {
    if (!sessionId || sessionId !== browserSession()) return;
    try {
      if (!point) sessionStorage.removeItem(storageKey);
      else
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ sessionId, ...point }),
        );
    } catch {
      // Keep the in-memory position for this page.
    }
  }

  return (
    <FloatingToolbar
      key={sessionId}
      language={language}
      label={language === "ru" ? "Администрирование" : "Administration"}
      initialPosition={initialPosition}
      onPositionChange={save}
    >
      {children}
    </FloatingToolbar>
  );
}

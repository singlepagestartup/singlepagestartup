"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import { useEffect, useMemo, type RefObject } from "react";

interface IProps {
  subjectId: string;
  socialModuleProfileId: string;
  socialModuleChatId: string;
  socialModuleThreadId: string;
  unreadMessageIds: ReadonlySet<string>;
  viewportRef: RefObject<HTMLDivElement | null>;
}

export function useMarkThreadRead({
  subjectId,
  socialModuleProfileId,
  socialModuleChatId,
  socialModuleThreadId,
  unreadMessageIds,
  viewportRef,
}: IProps) {
  const reported = useMemo(
    () => new Set<string>(),
    [
      subjectId,
      socialModuleProfileId,
      socialModuleChatId,
      socialModuleThreadId,
    ],
  );
  const { mutateAsync } = api.socialModuleChatFindByIdThreadMarkRead({
    id: subjectId,
    socialModuleChatId,
    socialModuleThreadId,
  });
  useEffect(() => {
    const viewport = viewportRef.current;
    if (
      !viewport ||
      !unreadMessageIds.size ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    let observer: IntersectionObserver | undefined;
    let observed = new Map<HTMLElement, string>();
    const selector = "[data-chat-message-id]";
    const active = () =>
      document.visibilityState === "visible" && document.hasFocus();

    function trackRows() {
      if (!observer || !viewport) return;
      const next = new Map<HTMLElement, string>();
      for (const row of viewport.querySelectorAll<HTMLElement>(selector)) {
        const id = row.dataset.chatMessageId;
        if (id && unreadMessageIds.has(id) && !reported.has(id))
          next.set(row, id);
      }
      for (const [row, id] of observed) {
        if (next.get(row) !== id) observer.unobserve(row);
      }
      for (const [row, id] of next) {
        if (observed.get(row) !== id) observer.observe(row);
      }
      observed = next;
    }

    function observeActiveDocument() {
      observer?.disconnect();
      observed.clear();
      observer = undefined;
      if (!active()) return;
      // The window viewport also accounts for clipping by the scroll container.
      const current = new IntersectionObserver(
        (entries) => {
          if (current !== observer || !active()) return;
          for (const entry of entries) {
            const row = entry.target as HTMLElement;
            const id = observed.get(row);
            if (
              !id ||
              id !== row.dataset.chatMessageId ||
              !viewport?.contains(row) ||
              !entry.isIntersecting ||
              !entry.intersectionRect.height ||
              !entry.intersectionRect.width ||
              reported.has(id)
            )
              continue;
            reported.add(id);
            void mutateAsync({
              id: subjectId,
              socialModuleChatId,
              socialModuleThreadId,
              data: { profileId: socialModuleProfileId, messageId: id },
            }).catch(() => {
              reported.delete(id);
            });
          }
        },
        { threshold: [0, 0.000001] },
      );
      observer = current;
      trackRows();
    }

    observeActiveDocument();
    const rows = new MutationObserver(trackRows);
    rows.observe(viewport, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-chat-message-id"],
    });
    document.addEventListener("visibilitychange", observeActiveDocument);
    window.addEventListener("focus", observeActiveDocument);
    window.addEventListener("blur", observeActiveDocument);
    return () => {
      rows.disconnect();
      observer?.disconnect();
      observer = undefined;
      document.removeEventListener("visibilitychange", observeActiveDocument);
      window.removeEventListener("focus", observeActiveDocument);
      window.removeEventListener("blur", observeActiveDocument);
    };
  }, [
    mutateAsync,
    reported,
    socialModuleProfileId,
    socialModuleChatId,
    socialModuleThreadId,
    subjectId,
    unreadMessageIds,
    viewportRef,
  ]);
}

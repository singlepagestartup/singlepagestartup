"use client";

import { useEffect, useRef } from "react";

// A Studio story changes views in place. Keep the story URL and its local
// records intact when moving between a list and a detail with Back / Forward.
export function useWorkspaceHistory<T>(initial: T, restore: (view: T) => void) {
  const start = useRef(initial);
  const scope = useRef<string | null>(null);

  useEffect(() => {
    function onPop(event: PopStateEvent) {
      const entry = event.state?.studioWorkspace;
      if (scope.current && entry?.scope === scope.current) restore(entry.view);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [restore]);

  function record(view: T, replace = false) {
    const history = window.history;
    if (!scope.current) {
      if (replace) return;
      scope.current = crypto.randomUUID();
      history.replaceState(
        {
          ...history.state,
          studioWorkspace: { scope: scope.current, view: start.current },
        },
        "",
      );
    }
    const state = {
      ...history.state,
      studioWorkspace: { scope: scope.current, view },
    };
    if (replace) history.replaceState(state, "");
    else history.pushState(state, "");
  }

  return record;
}

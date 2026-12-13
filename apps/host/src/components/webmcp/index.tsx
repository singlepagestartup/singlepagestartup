"use client";

import { useEffect } from "react";
import { createSiteSearchTool } from "./site-search";

interface IModelContext {
  registerTool(
    tool: ReturnType<typeof createSiteSearchTool>,
    options: { signal: AbortSignal },
  ): void | Promise<void>;
}

interface IWebMcpTarget {
  modelContext?: IModelContext;
}

export function WebMcp() {
  useEffect(() => {
    const primary = (document as Document & IWebMcpTarget).modelContext;
    const modelContext =
      typeof primary?.registerTool === "function"
        ? primary
        : (navigator as Navigator & IWebMcpTarget).modelContext;
    if (typeof modelContext?.registerTool !== "function") return;

    const controller = new AbortController();
    try {
      void Promise.resolve(
        modelContext.registerTool(
          createSiteSearchTool(window.location.origin, controller.signal),
          { signal: controller.signal },
        ),
      ).catch(() => controller.abort());
    } catch {
      controller.abort();
    }

    return () => controller.abort();
  }, []);

  return null;
}

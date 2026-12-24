"use client";

import { useState } from "react";
import { Button } from "@sps/shared-ui-shadcn";
import { AdminV2PageShell } from "../shared/AdminV2PageShell";
import { LogPreview } from "./LogPreview";
import type { IComponentPropsExtended } from "./interface";

export function Component({ logState, children }: IComponentPropsExtended) {
  const [activeTab, setActiveTab] = useState(logState ? "Logs" : "General");
  const tabs = (
    <nav aria-label="Settings" className="flex items-center gap-1">
      {["General", "Logs"].map((label) => (
        <Button
          key={label}
          type="button"
          size="sm"
          variant="ghost"
          aria-current={activeTab === label ? "page" : undefined}
          className="h-8 w-auto rounded-lg px-3 text-xs text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:font-semibold aria-[current=page]:text-foreground pointer-coarse:min-h-11"
          onClick={() => setActiveTab(label)}
        >
          {label}
        </Button>
      ))}
    </nav>
  );
  if (activeTab === "Logs") {
    return (
      <main className="min-h-screen min-w-0 flex-1 overflow-auto bg-background p-4 md:p-6">
        <section className="mx-auto max-w-7xl space-y-6">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
            {tabs}
          </div>
          <LogPreview mode={logState ?? "events"} />
        </section>
      </main>
    );
  }
  return (
    <AdminV2PageShell
      activePath="/admin/settings"
      eyebrow="host.page"
      title="Workspace settings"
      description="Manage the account and preferences for this workspace."
    >
      {tabs}
      {children}
    </AdminV2PageShell>
  );
}

"use client";

import { useState } from "react";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as ClientReader } from "./client";
import type { IContentProps, TConsultantScreen } from "./interface";

export function Component({ language }: IContentProps) {
  const [screen, setScreen] = useState<TConsultantScreen | null>(null);
  const fallback = (
    <ClientReader
      language={language}
      screen={screen}
      onScreenChange={setScreen}
    />
  );
  return (
    <Subject
      isServer={false}
      variant="authentication-me-default"
      fallback={fallback}
      skeleton={
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {language === "ru" ? "Подключаемся…" : "Connecting…"}
        </p>
      }
    >
      {({ data, authenticated }) => (
        <ClientReader
          language={language}
          subject={authenticated ? data : undefined}
          screen={screen}
          onScreenChange={setScreen}
        />
      )}
    </Subject>
  );
}

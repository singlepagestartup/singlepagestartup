"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as Consultant } from "./client";
import type { IContentProps } from "./interface";

function SignIn({ language }: IContentProps) {
  const pathname = usePathname();
  const [mode, setMode] = useState<
    "authentication" | "registration" | "forgot-password"
  >("authentication");

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <Subject
        key={mode}
        isServer={false}
        variant="authentication-email-and-password-form-default"
        mode={mode}
        onModeChange={setMode}
        language={language}
        successHref={pathname}
        className="p-4 sm:p-5"
      />
    </div>
  );
}

export function Component({ language }: IContentProps) {
  const fallback = <SignIn language={language} />;
  return (
    <Subject
      language={language}
      isServer={false}
      variant="authentication-me-default"
      fallback={fallback}
      skeleton={
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {language === "ru" ? "Подключаемся…" : "Connecting…"}
        </p>
      }
    >
      {({ data, authenticated }) =>
        authenticated && data ? (
          <Consultant key={data.id} language={language} subject={data} />
        ) : (
          fallback
        )
      }
    </Subject>
  );
}

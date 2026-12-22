"use client";

import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as Consultant } from "./Conversation";
import type { IContentProps } from "./interface";

export function Component({ language }: IContentProps) {
  const fallback = (
    <p role="alert" className="p-4 text-sm text-muted-foreground">
      {language === "ru"
        ? "Не удалось открыть переписку. Обновите страницу."
        : "Could not open the conversation. Refresh the page."}
    </p>
  );
  return (
    <Subject
      language={language}
      isServer={false}
      variant="authentication-me-default"
      waitForAuthenticationInit
      fallback={fallback}
      skeleton={
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {language === "ru" ? "Подключаемся…" : "Connecting…"}
        </p>
      }
    >
      {({ data }) =>
        data ? (
          <Consultant key={data.id} language={language} subject={data} />
        ) : (
          fallback
        )
      }
    </Subject>
  );
}

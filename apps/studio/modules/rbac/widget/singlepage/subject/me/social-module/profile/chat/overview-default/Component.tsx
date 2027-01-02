import { Component as WebsiteBuilderModuleWidget } from "../../../../../../../../../website-builder/widget";
import { Component as Subject } from "../../../../../../../../subject";
import { studioAccount } from "../../../../../../../../subject/singlepage/me/account/fixture";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  const state = props.state || "ready";
  return (
    <div
      className="h-full min-h-0"
      data-module="rbac"
      data-model="widget"
      data-variant={
        props.variant ||
        "subject-me-social-module-profile-chat-overview-default"
      }
    >
      <WebsiteBuilderModuleWidget
        variant="content-social-chat-default"
        className="h-full min-h-0"
      >
        {state === "ready" ? (
          props.children || (
            <Subject
              variant="social-module-profile-chat-overview-default"
              id={studioAccount.subject.id}
            />
          )
        ) : state === "loading" ? (
          <div role="status" aria-busy="true" className="space-y-4 p-5">
            <p>Loading chats…</p>
            <div className="h-24 rounded-xl bg-muted motion-safe:animate-pulse" />
          </div>
        ) : (
          <div
            role={
              state === "error" || state === "access-denied"
                ? "alert"
                : "status"
            }
            className="p-5 text-sm text-muted-foreground"
          >
            {state === "empty"
              ? "No chats yet."
              : state === "access-denied"
                ? "You do not have access to this chat."
                : state === "sign-in-required"
                  ? "Sign in to view chats."
                  : "Couldn't load this chat."}
            {state === "error" ? (
              <button
                type="button"
                onClick={props.onRetry}
                className="ml-3 rounded-lg border border-border px-3 py-2 text-foreground"
              >
                Try again
              </button>
            ) : null}
          </div>
        )}
      </WebsiteBuilderModuleWidget>
    </div>
  );
}

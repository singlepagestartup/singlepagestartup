"use client";
import type { MouseEvent, ReactNode } from "react";
import { Component as Layout } from "../../../layout";
import { Component as RbacModuleSubject } from "../../../../rbac/subject";
import { resolveFrameworkLink } from "../framework/navigation";

export function AuthenticationPage({
  variant,
  language = "ru",
  path,
  children,
}: {
  variant: string;
  language?: "ru" | "en";
  path: string;
  children: ReactNode;
}) {
  function navigate(event: MouseEvent<HTMLDivElement>) {
    const anchor = (event.target as Element).closest("a");
    if (
      !anchor ||
      anchor.target ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const href = anchor.getAttribute("href");
    if (!href?.startsWith("/")) return;
    const link = resolveFrameworkLink(href);
    if (typeof link === "string") return;
    event.preventDefault();
    event.stopPropagation();
    const url = new URL(link.href, window.location.href);
    if (language === "en") url.searchParams.set("args", "language:en");
    (window.top ?? window).location.href = url.href;
  }
  return (
    <div
      data-module="host"
      data-model="page"
      data-variant={variant}
      lang={language}
    >
      <Layout
        variant="website"
        language={language}
        activeHref={path}
        signedIn={false}
        cartButton={null}
        footer="compact"
        subjectAccount={
          <RbacModuleSubject
            variant="me-account"
            language={language}
            signedIn={false}
          />
        }
      >
        <div
          className="min-w-0"
          data-ds-page={"host.page." + variant}
          data-ds-route={path}
          onClick={navigate}
        >
          {children}
        </div>
      </Layout>
    </div>
  );
}

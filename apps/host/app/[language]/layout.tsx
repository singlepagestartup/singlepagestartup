/**
 * Required for image-generator, without importing fonts.css compilled fonts
 * have random hash names <hash>.p.ttf, not Bold.<hash>.ttf
 */
import "../../styles/fonts.css";
import "../../styles/tailwind.css";

import { fonts } from "../fonts";
import React from "react";
import { Toaster } from "@sps/ui-adapter/toast";
import { Component as RbacSubject } from "@sps/rbac/models/subject/frontend/component";
import { GoogleTagManager, GoogleAnalytics } from "@next/third-parties/google";
import type { Metadata } from "next";
import {
  AGENT_SEARCH_DOCUMENTATION,
  AGENT_SEARCH_INSTRUCTIONS,
  AGENT_SEARCH_PATH,
  GOOGLE_ANALYTICS_ID,
  GOOGLE_TAG_MANAGER_ID,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  YANDEX_METRIKA_ID,
} from "@sps/shared-utils";
import { PublicReadPermission } from "../../src/components/admin/access";
import { CookiesProvider } from "../../src/components/cookies-provider";
import { Component as Revalidation } from "../../src/components/revalidation";
import { WebMcp } from "../../src/components/webmcp";
import http from "http";
import https from "https";
import { YandexMetrika } from "@sps/shared-third-parties";

http.globalAgent.maxSockets = 1000;
https.globalAgent.maxSockets = 1000;

const agentSearchEndpoint = `${AGENT_SEARCH_PATH}?q={query}`;

export const metadata: Metadata = {
  other: {
    "agent:instructions": AGENT_SEARCH_INSTRUCTIONS,
    "agent:endpoint":
      URL.parse(agentSearchEndpoint, NEXT_PUBLIC_HOST_SERVICE_URL)?.href ??
      agentSearchEndpoint,
    "agent:method": "GET",
    "agent:documentation": AGENT_SEARCH_DOCUMENTATION,
  },
};

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ language: string }>;
}) {
  const { language } = await params;

  return (
    <html className="scroll-smooth" lang={language}>
      {GOOGLE_TAG_MANAGER_ID ? (
        <GoogleTagManager gtmId={GOOGLE_TAG_MANAGER_ID} />
      ) : null}
      {YANDEX_METRIKA_ID ? <YandexMetrika id={YANDEX_METRIKA_ID} /> : null}
      <body
        className={`${fonts.defaultFont.variable} ${fonts.primaryFont.variable}`}
      >
        <WebMcp />
        <CookiesProvider>
          <RbacSubject
            language={language}
            isServer={false}
            variant="authentication-init-default"
          />
          <Revalidation language={language} isServer={true} />
          <div className="relative">
            <PublicReadPermission language={language}>
              {children}
            </PublicReadPermission>
            <Toaster />
          </div>
        </CookiesProvider>
      </body>
      {GOOGLE_ANALYTICS_ID ? (
        <GoogleAnalytics gaId={GOOGLE_ANALYTICS_ID} />
      ) : null}
    </html>
  );
}

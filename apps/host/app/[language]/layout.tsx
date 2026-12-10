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
import {
  GOOGLE_ANALYTICS_ID,
  GOOGLE_TAG_MANAGER_ID,
  YANDEX_METRIKA_ID,
} from "@sps/shared-utils";
import { CookiesProvider } from "../../src/components/cookies-provider";
import { Component as Revalidation } from "../../src/components/revalidation";
import http from "http";
import https from "https";
import { YandexMetrika } from "@sps/shared-third-parties";

http.globalAgent.maxSockets = 1000;
https.globalAgent.maxSockets = 1000;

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
        <CookiesProvider>
          <RbacSubject
            language={language}
            isServer={false}
            variant="authentication-init-default"
          />
          <Revalidation language={language} isServer={true} />
          <div className="relative">
            {children}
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

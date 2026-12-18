import type { IComponentProps, IComponentVariantProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { Component as RbacModuleSubject } from "../../../../rbac/subject/index";

import { AdminV2PageShell } from "../shared/AdminV2PageShell";

export function AdminSettings({
  variant = "admin-settings",
}: IComponentProps = {}) {
  return (
    <div
      data-ds-page="host.page.admin-settings"
      data-module="host"
      data-model="page"
      data-variant={variant}
    >
      <AdminV2PageShell
        activePath="/admin/settings"
        eyebrow="host.page"
        title="Workspace settings"
        description="Manage the account and preferences for this workspace."
      >
        <RbacModuleSubject variant="admin-v2-settings" />
        <section className="mt-6 space-y-4 rounded-xl border bg-card p-5 text-card-foreground shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Search indexing</h2>
            <button
              type="button"
              className="rounded-md border px-4 py-2 text-sm"
            >
              Check again
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              "Google Search Console",
              "Bing Webmaster Tools",
              "Yandex Webmaster",
            ].map((name) => (
              <div
                key={name}
                className="space-y-1 rounded-lg border p-3 text-sm"
              >
                <p className="font-medium">{name}</p>
                <p className="text-muted-foreground">DNS record found</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Check ownership and sitemap processing in each webmaster account.
          </p>
          <h3 className="border-t pt-4 font-semibold">IndexNow</h3>
          <p className="text-sm">Key verified. Select new or updated pages.</p>
          <input
            aria-label="Filter URLs"
            placeholder="Filter URLs"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <div className="divide-y rounded-md border">
            {["/en/blog", "/en/blog/articles/framework-host", "/ru/blog"].map(
              (url, index) => (
                <label
                  key={url}
                  className="flex items-center gap-3 p-3 text-sm"
                >
                  <input type="checkbox" defaultChecked={index === 1} />
                  {url}
                </label>
              ),
            )}
          </div>
          <button
            type="button"
            className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            Send to IndexNow (1)
          </button>
        </section>
      </AdminV2PageShell>
    </div>
  );
}

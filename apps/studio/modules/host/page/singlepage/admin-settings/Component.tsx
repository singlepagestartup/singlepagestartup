import type { IComponentProps, IComponentVariantProps } from "./interface";
export type { IComponentVariantProps } from "./interface";
import { Component as RbacModuleSubject } from "../../../../rbac/subject/index";

import { LogPreview } from "./LogPreview";
import { AdminV2PageShell } from "../shared/AdminV2PageShell";

export function AdminSettings({
  variant = "admin-settings",
  language = "en",
  logState,
  scanState = "complete",
}: IComponentProps = {}) {
  if (logState) return <LogPreview key={logState} mode={logState} />;
  const ru = language === "ru";
  const status = {
    complete: ru ? "Завершено" : "Complete",
    running: ru ? "Проверка идёт" : "Checking pages",
    failed: ru ? "Проверка прервана" : "Scan interrupted",
    baseline: ru
      ? "Исходная сверка ещё не выполнена"
      : "Initial baseline not established",
  }[scanState];
  const metrics = [
    [
      ru ? "Проверено" : "Checked",
      logState,
      scanState === "running" ? "52 / 158" : "158 / 158",
    ],
    [ru ? "Новые" : "New", "2"],
    [ru ? "Изменённые" : "Changed", "4"],
    [ru ? "Пропущено" : "Skipped", "1"],
    [ru ? "Принято IndexNow" : "Accepted by IndexNow", "3"],
    [ru ? "Ожидают отправки" : "Pending submission", "3"],
  ];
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
            <h2 className="text-xl font-semibold">
              {ru ? "Индексация сайта" : "Search indexing"}
            </h2>
            <button
              type="button"
              className="rounded-md border px-4 py-2 text-sm"
            >
              {ru ? "Проверить ещё раз" : "Check again"}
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
                <p className="text-muted-foreground">
                  {ru ? "Запись DNS найдена" : "DNS record found"}
                </p>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {ru
              ? "Проверьте права на сайт и статус карты в каждом кабинете."
              : "Check ownership and sitemap processing in each webmaster account."}
          </p>
          <h3 className="flex flex-wrap gap-x-1 border-t pt-4 font-semibold">
            <span className="shrink-0">IndexNow ·</span>
            <span className="min-w-0 max-w-full break-all">
              https://singlepagestartup.com
            </span>
          </h3>
          <p className="text-sm">
            {ru ? "Ключ подтверждён." : "Key verified."}
          </p>
          <div className="min-w-0 space-y-3 rounded-lg border p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h4 className="font-semibold">
                  {ru ? "Проверка изменений" : "Content change scan"}
                </h4>
                <p className="text-muted-foreground">
                  {ru ? "Каждый день в 04:00 МСК" : "Daily at 04:00 MSK"}
                </p>
              </div>
              <button
                type="button"
                disabled={scanState === "running"}
                className="rounded-md border px-3 py-2 font-medium disabled:opacity-50"
              >
                {scanState === "running"
                  ? ru
                    ? "Проверяем…"
                    : "Scanning…"
                  : ru
                    ? "Проверить изменения сейчас"
                    : "Check changes now"}
              </button>
            </div>
            <p className="font-medium">{status}</p>
            {scanState === "baseline" && (
              <p className="text-muted-foreground">
                {ru
                  ? "Первая сверка сохранит исходные хеши без массовой отправки."
                  : "The first scan saves the baseline without submitting all pages."}
              </p>
            )}
            {scanState === "failed" && (
              <p className="text-destructive">
                {ru
                  ? "Проверка прервана. Запустите её ещё раз."
                  : "The scan was interrupted. Start it again."}
              </p>
            )}
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {metrics.map(([label, count]) => (
                <div key={label} className="space-y-1 rounded-md bg-muted p-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {scanState === "baseline" ? "0" : count}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-muted-foreground">
              {ru
                ? "Ручная проверка не отправляет адреса. Выберите их для досрочной отправки."
                : "A manual scan finds changes without submitting URLs. Select pages to send early."}
            </p>
            {scanState !== "baseline" && (
              <div className="space-y-2">
                <h5 className="font-medium">
                  {ru ? "Ожидающие адреса" : "Pending URLs"}
                </h5>
                <div className="max-h-48 divide-y overflow-y-auto rounded-md border">
                  {[
                    "/en/blog/articles/framework-host",
                    "/ru/framework/modules/host",
                    "/ru/blog",
                  ].map((url, index) => (
                    <label
                      key={url}
                      className="flex items-center gap-3 p-3 text-sm"
                    >
                      <input type="checkbox" defaultChecked={index === 0} />
                      <span className="min-w-0 break-all">{url}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
          <h4 className="font-semibold">
            {ru ? "Все публичные страницы" : "All public pages"}
          </h4>
          <input
            aria-label={ru ? "Поиск по адресу страницы" : "Filter URLs"}
            placeholder={ru ? "Поиск по адресу страницы" : "Filter URLs"}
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
                  <span className="min-w-0 break-all">{url}</span>
                </label>
              ),
            )}
          </div>
          <button
            type="button"
            disabled={scanState === "running"}
            className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
          >
            {ru ? "Отправить в IndexNow (1)" : "Send to IndexNow (1)"}
          </button>
        </section>
      </AdminV2PageShell>
    </div>
  );
}

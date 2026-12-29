"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/client";
import type {
  IIndexingScan,
  IIndexingSubmission,
} from "@sps/host/models/page/sdk/model";
import { Button, Card, Checkbox, Input } from "@sps/shared-ui-shadcn";
import { INDEXNOW_BATCH_SIZE, INDEXING_PAGE_SIZE } from "@sps/shared-utils";
import { indexingCopy, webmasterLinks } from "./data";
import type { ISettingsPageProps } from "./interface";

const scanPollInterval = 5000;
const scanPollLimit = 120;

interface IPageRowProps {
  url: string;
  checked: boolean;
  disabled: boolean;
  toggle: (url: string) => void;
}

const PageRow = memo(function PageRow(props: IPageRowProps) {
  return (
    <div className="flex items-center gap-3 p-3 text-sm">
      <Checkbox
        aria-label={props.url}
        disabled={props.disabled}
        checked={props.checked}
        onCheckedChange={() => props.toggle(props.url)}
      />
      <a
        className="min-w-0 break-all hover:underline"
        target="_blank"
        rel="noreferrer"
        href={props.url}
      >
        {new URL(props.url).pathname}
      </a>
    </div>
  );
});

interface IResultProps extends ISettingsPageProps {
  result: IIndexingSubmission;
  activeRetryAt?: string;
}

function Result({ result, language, activeRetryAt }: IResultProps) {
  const text = indexingCopy[language === "ru" ? "ru" : "en"];
  const status = result.status;
  let message: string | undefined;
  if (result.busy) {
    message = text.scan.activeSubmission;
  } else if (status === undefined) {
    if (result.retryAt) {
      message = text.deferred;
    } else if (result.key !== "verified") {
      message = text.key[result.key];
    }
  } else if (status === 200) {
    message = text.accepted;
  } else if (status === 202) {
    message = text.pending;
  } else if (status === 429) {
    message = text.busy;
  } else if (status === 0) {
    message = text.unknown;
  } else if (status >= 500) {
    message = text.retry;
  } else {
    message = text.rejected;
  }
  return (
    <div role="status" className="space-y-2 rounded-lg bg-muted p-3 text-sm">
      {message && (
        <p>
          {status && status > 0 ? `HTTP ${status} · ` : ""}
          {message}
        </p>
      )}
      {result.retryAt && result.retryAt !== activeRetryAt && (
        <p>
          {text.retryAt}{" "}
          <time dateTime={result.retryAt}>
            {new Date(result.retryAt).toLocaleString(language)}
          </time>
          .
        </p>
      )}
      {result.submitted.map((url) => (
        <p className="break-all" key={url}>
          {url}
        </p>
      ))}
      {result.skipped.length > 0 && (
        <p className="font-medium">{text.skipped}</p>
      )}
      {result.skipped.map(({ url, reason }) => (
        <p className="break-all" key={url}>
          {url} — {text.reason[reason]}
        </p>
      ))}
    </div>
  );
}

interface IScanPanelProps extends ISettingsPageProps {
  scan: IIndexingScan;
  start: () => void;
  starting: boolean;
  disabled: boolean;
  startFailed: boolean;
  expired: boolean;
  selected: string[];
  toggle: (url: string) => void;
  sending: boolean;
}

function ScanPanel(props: IScanPanelProps) {
  const text = indexingCopy[props.language === "ru" ? "ru" : "en"].scan;
  const { scan } = props;
  const metrics = [
    { label: text.checked, value: `${scan.read} / ${scan.total}` },
    { label: text.created, value: scan.created },
    { label: text.changed, value: scan.changed },
    { label: text.skipped, value: scan.skipped },
    { label: text.submitted, value: scan.submitted },
    { label: text.pending, value: scan.pending },
  ];
  let error;
  if (scan.error) {
    if (Object.hasOwn(text.errors, scan.error)) {
      error = text.errors[scan.error as keyof typeof text.errors];
    } else if (scan.error.startsWith("indexnow-")) {
      error = text.providerError;
    } else if (
      ["disabled", "unconfigured", "invalid", "unavailable"].includes(
        scan.error,
      )
    ) {
      error = text.keyError;
    } else {
      error = text.genericError;
    }
  }
  const retry = scan.status === "failed" || scan.status === "waiting";
  return (
    <section className="min-w-0 space-y-3 rounded-lg border p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h4 className="font-semibold">{text.title}</h4>
          <p className="text-muted-foreground">
            {scan.automatic ? text.schedule : text.automaticOff}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="!w-auto h-auto whitespace-normal"
          disabled={props.disabled}
          onClick={props.start}
        >
          {props.starting ? text.starting : retry ? text.retry : text.start}
        </Button>
      </div>
      <p role="status" className="font-medium">
        {text.status[scan.status]}
      </p>
      {scan.baseline && (
        <p className="text-muted-foreground">
          {scan.status === "complete" ? text.baselineComplete : text.baseline}
        </p>
      )}
      {scan.completedAt && (
        <p className="text-muted-foreground">
          {text.completed}{" "}
          <time dateTime={scan.completedAt}>
            {new Date(scan.completedAt).toLocaleString(props.language)}
          </time>
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {props.startFailed && (
        <p role="alert" className="text-destructive">
          {text.startFailed}
        </p>
      )}
      {props.expired && (
        <p role="status" className="text-muted-foreground">
          {text.pollingEnded}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {metrics.map(({ label, value }) => (
          <div
            key={label}
            className="min-w-0 space-y-1 rounded-md bg-muted p-3"
          >
            <dt className="break-words text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground">{text.preview}</p>
      <h5 className="font-medium">{text.pendingUrls}</h5>
      {scan.pending === 0 && (
        <p className="text-muted-foreground">{text.noPending}</p>
      )}
      {scan.pendingUrls.length > 0 && (
        <div className="max-h-48 divide-y overflow-y-auto rounded-md border">
          {scan.pendingUrls.map((url) => {
            const checked = props.selected.includes(url);
            return (
              <PageRow
                key={url}
                url={url}
                checked={checked}
                disabled={
                  props.sending ||
                  (!checked && props.selected.length >= INDEXNOW_BATCH_SIZE)
                }
                toggle={props.toggle}
              />
            );
          })}
        </div>
      )}
      {scan.pending > scan.pendingUrls.length && (
        <p className="text-muted-foreground">{text.limitedPending}</p>
      )}
    </section>
  );
}

export function Indexing({ language }: ISettingsPageProps) {
  const text = indexingCopy[language === "ru" ? "ru" : "en"];
  const check = hostModulePageApi.indexingCheck();
  const scan = hostModulePageApi.indexingScan();
  const submit = hostModulePageApi.indexingSubmit();
  const [pollCount, setPollCount] = useState(0);
  const [submissionInProgress, setSubmissionInProgress] = useState(false);
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = useCallback((url: string) => {
    setSelected((current) =>
      current.includes(url)
        ? current.filter((item) => item !== url)
        : current.length < INDEXNOW_BATCH_SIZE
          ? [...current, url]
          : current,
    );
  }, []);
  const state = check.data;
  const running = state?.scan?.status === "running";
  const key = state?.key;
  const submitting = submit.isPending || submissionInProgress;
  const retryAt = state?.scan?.retryAt;
  const coolingDown = Boolean(retryAt && Date.parse(retryAt) > Date.now());
  const { refetch: refreshStatus } = check;
  useEffect(() => {
    if (
      !running ||
      check.isFetching ||
      check.isError ||
      scan.isPending ||
      pollCount >= scanPollLimit
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setPollCount((count) => count + 1);
      void refreshStatus();
    }, scanPollInterval);
    return () => window.clearTimeout(timer);
  }, [
    running,
    check.isFetching,
    check.isError,
    scan.isPending,
    pollCount,
    refreshStatus,
  ]);

  useEffect(() => {
    if (
      !retryAt ||
      !coolingDown ||
      check.isFetching ||
      submitting ||
      scan.isPending
    ) {
      return;
    }
    const delay = Math.min(
      2_147_483_647,
      Math.max(0, Date.parse(retryAt) - Date.now()),
    );
    const timer = window.setTimeout(() => {
      void refreshStatus();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    retryAt,
    coolingDown,
    check.isFetching,
    submitting,
    scan.isPending,
    refreshStatus,
  ]);

  function refresh() {
    submit.reset();
    scan.reset();
    setOffset(0);
    setQuery("");
    setSelected([]);
    setPollCount(0);
    void refreshStatus();
  }
  function startScan() {
    setPollCount(0);
    scan.mutate();
  }
  async function submitSelected() {
    setSubmissionInProgress(true);
    try {
      const result = await submit.mutateAsync({ data: { urls: selected } });
      if (result.status === 200 || result.status === 202) {
        setSelected(result.skipped.map((item) => item.url));
      }
    } catch {
      // The SDK exposes the submission error in its result state.
    } finally {
      setPollCount(0);
      try {
        await refreshStatus();
      } finally {
        setSubmissionInProgress(false);
      }
    }
  }

  return (
    <Card
      id="indexing"
      className="min-w-0 space-y-4 p-5"
      data-testid="indexing-settings"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{text.title}</h2>
        <Button
          className="!w-auto"
          type="button"
          variant="outline"
          onClick={refresh}
          disabled={check.isFetching || submitting || scan.isPending}
        >
          {check.isFetching ? text.checking : state ? text.again : text.check}
        </Button>
      </div>
      {!state && <p className="text-sm text-muted-foreground">{text.hint}</p>}
      {check.isError && <p role="alert">{text.failed}</p>}
      {state && key && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {webmasterLinks.map((link) => (
              <div
                key={link.id}
                className="space-y-1 rounded-lg border p-3 text-sm"
              >
                <a
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium underline underline-offset-4"
                  href={link.href}
                >
                  {link.id === "yandex" && language === "ru"
                    ? "Яндекс Вебмастер"
                    : link.name}
                </a>
                <p className="text-muted-foreground">
                  {text.dns[state.dns[link.id]]}
                </p>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {text.accounts}{" "}
            <a
              className="underline underline-offset-4"
              href={state.origin + "/sitemap.xml"}
              target="_blank"
              rel="noreferrer"
            >
              {text.sitemap}
            </a>
          </p>
          <h3 className="flex flex-wrap gap-x-1 border-t pt-4 font-semibold">
            <span className="shrink-0">IndexNow ·</span>
            <span className="min-w-0 max-w-full break-all">{state.origin}</span>
          </h3>
          <p role="status" className="text-sm">
            {text.key[key]}
          </p>
          {state.scan && (
            <ScanPanel
              language={language}
              scan={state.scan}
              start={startScan}
              starting={scan.isPending}
              disabled={
                key !== "verified" ||
                running ||
                scan.isPending ||
                submitting ||
                check.isFetching ||
                check.isError
              }
              startFailed={scan.isError}
              expired={running && pollCount >= scanPollLimit}
              selected={selected}
              toggle={toggle}
              sending={submitting || key !== "verified"}
            />
          )}
          {key === "verified" && (
            <>
              <h4 className="font-semibold">{text.scan.allPages}</h4>
              <p className="text-sm text-muted-foreground">
                {text.limit} {INDEXNOW_BATCH_SIZE} {text.urls}.
              </p>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  setQuery(
                    String(
                      new FormData(event.currentTarget).get("filter") ?? "",
                    ).trim(),
                  );
                  setOffset(0);
                }}
              >
                <Input
                  className="min-w-0"
                  name="filter"
                  maxLength={2048}
                  aria-label={text.filter}
                  placeholder={text.filter}
                />
                <Button className="!w-auto" type="submit" variant="outline">
                  {text.find}
                </Button>
              </form>
              <PageList
                language={language}
                query={query}
                offset={offset}
                setOffset={setOffset}
                selected={selected}
                toggle={toggle}
                sending={submitting}
              />
              {selected.length > 0 && (
                <div className="space-y-1 text-sm">
                  <p className="font-medium">
                    {text.selected} ({selected.length})
                  </p>
                  {selected.map((url) => (
                    <p className="break-all" key={url}>
                      {url}
                    </p>
                  ))}
                </div>
              )}
              {coolingDown && retryAt && (
                <p role="status" className="text-sm text-muted-foreground">
                  {text.retryAt}{" "}
                  <time dateTime={retryAt}>
                    {new Date(retryAt).toLocaleString(language)}
                  </time>
                  .
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  className="!w-auto h-auto whitespace-normal"
                  type="button"
                  disabled={
                    !selected.length ||
                    submitting ||
                    scan.isPending ||
                    running ||
                    check.isFetching ||
                    check.isError ||
                    coolingDown
                  }
                  onClick={submitSelected}
                >
                  {submitting
                    ? text.sending
                    : `${text.submit} (${selected.length})`}
                </Button>
                {selected.length > 0 && (
                  <Button
                    className="!w-auto"
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => setSelected([])}
                  >
                    {text.clear}
                  </Button>
                )}
              </div>
            </>
          )}
          {submit.isError && <p role="alert">{text.unknown}</p>}
          {submit.data && (
            <Result
              language={language}
              result={submit.data}
              activeRetryAt={
                coolingDown && key === "verified" ? retryAt : undefined
              }
            />
          )}
        </>
      )}
    </Card>
  );
}

interface IPageListProps extends ISettingsPageProps {
  query: string;
  offset: number;
  setOffset: (offset: number) => void;
  selected: string[];
  toggle: (url: string) => void;
  sending: boolean;
}
function PageList(props: IPageListProps) {
  const text = indexingCopy[props.language === "ru" ? "ru" : "en"];
  const pages = hostModulePageApi.indexingPageFind({
    params: { query: props.query, offset: props.offset },
  });
  if (pages.isError) return <p role="alert">{text.failed}</p>;
  if (!pages.data) return <p role="status">{text.loading}</p>;
  const { urls, total } = pages.data;
  const end = props.offset + urls.length;
  return (
    <>
      {urls.length === 0 ? (
        <p>{text.empty}</p>
      ) : (
        <div
          key={props.query + ":" + props.offset}
          className="max-h-64 divide-y overflow-y-auto rounded-md border"
        >
          {urls.map((url) => {
            const checked = props.selected.includes(url);
            return (
              <PageRow
                key={url}
                url={url}
                checked={checked}
                disabled={
                  props.sending ||
                  (!checked && props.selected.length >= INDEXNOW_BATCH_SIZE)
                }
                toggle={props.toggle}
              />
            );
          })}
        </div>
      )}
      {(props.offset > 0 || end < total) && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Button
            className="!w-auto"
            type="button"
            variant="outline"
            size="sm"
            disabled={props.offset === 0}
            onClick={() =>
              props.setOffset(Math.max(0, props.offset - INDEXING_PAGE_SIZE))
            }
          >
            {text.prev}
          </Button>
          {urls.length > 0 && (
            <span>
              {props.offset + 1}–{end} {text.of} {total}
            </span>
          )}
          <Button
            className="!w-auto"
            type="button"
            variant="outline"
            size="sm"
            disabled={end >= total}
            onClick={() => props.setOffset(end)}
          >
            {text.next}
          </Button>
        </div>
      )}
    </>
  );
}

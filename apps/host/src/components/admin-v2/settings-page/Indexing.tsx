"use client";

import { memo, useCallback, useState } from "react";
import { api } from "@sps/host/models/page/sdk/client";
import type { IIndexingSubmission } from "@sps/host/models/page/sdk/model";
import { Button, Card, Checkbox, Input } from "@sps/shared-ui-shadcn";
import { INDEXNOW_BATCH_SIZE, INDEXING_PAGE_SIZE } from "@sps/shared-utils";
import { indexingCopy, webmasterLinks } from "./data";
import type { ISettingsPageProps } from "./interface";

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
}

function Result({ result, language }: IResultProps) {
  const text = indexingCopy[language === "ru" ? "ru" : "en"];
  const status = result.status;
  const message =
    status === 200
      ? text.accepted
      : status === 202
        ? text.pending
        : status === 429
          ? text.busy
          : !status
            ? text.unknown
            : status >= 500
              ? text.retry
              : text.rejected;
  return (
    <div role="status" className="space-y-2 rounded-lg bg-muted p-3 text-sm">
      {status !== undefined && (
        <p>
          {status > 0 ? `HTTP ${status} · ` : ""}
          {message}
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

export function Indexing({ language }: ISettingsPageProps) {
  const text = indexingCopy[language === "ru" ? "ru" : "en"];
  const check = api.checkIndexing();
  const submit = api.submitIndexing();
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
  const key = submit.data?.key ?? state?.key;
  function refresh() {
    submit.reset();
    setOffset(0);
    setQuery("");
    setSelected([]);
    check.mutate();
  }

  return (
    <Card className="min-w-0 space-y-4 p-5" data-testid="indexing-settings">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{text.title}</h2>
        <Button
          className="!w-auto"
          type="button"
          variant="outline"
          onClick={refresh}
          disabled={check.isPending || submit.isPending}
        >
          {check.isPending ? text.checking : state ? text.again : text.check}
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
          <h3 className="border-t pt-4 font-semibold">
            IndexNow · <span className="break-all">{state.origin}</span>
          </h3>
          <p role="status" className="text-sm">
            {text.key[key]}
          </p>
          {key === "verified" && (
            <>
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
                sending={submit.isPending}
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
              <div className="flex flex-wrap gap-2">
                <Button
                  className="!w-auto h-auto whitespace-normal"
                  type="button"
                  disabled={!selected.length || submit.isPending}
                  onClick={() =>
                    submit.mutate(selected, {
                      onSuccess: (result) => {
                        if (result.status === 200 || result.status === 202)
                          setSelected(result.skipped.map((item) => item.url));
                      },
                    })
                  }
                >
                  {submit.isPending
                    ? text.sending
                    : `${text.submit} (${selected.length})`}
                </Button>
                {selected.length > 0 && (
                  <Button
                    className="!w-auto"
                    type="button"
                    variant="outline"
                    disabled={submit.isPending}
                    onClick={() => setSelected([])}
                  >
                    {text.clear}
                  </Button>
                )}
              </div>
            </>
          )}
          {submit.isError && <p role="alert">{text.unknown}</p>}
          {submit.data && key === "verified" && (
            <Result language={language} result={submit.data} />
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
  const pages = api.indexingPages(props.query, props.offset);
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

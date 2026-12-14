"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@sps/shared-ui-shadcn";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Component as List } from "./Component";
import { DetailEditor } from "./DetailEditor";
import type { IComponentProps } from "./interface";
import { labels } from "./labels";

const pageSize = 20;

interface IDetailReaderProps {
  language: string;
  widgetId: string;
  onClose: () => void;
  onAccessDenied: () => void;
}

function DetailReader(props: IDetailReaderProps) {
  const text = labels(props.language);
  const detail = api.protectedWidgetAdminDetail({ widgetId: props.widgetId });
  const [denied, setDenied] = useState(false);

  async function reload() {
    const result = await detail.refetch();
    if (result.isSuccess) {
      setDenied(false);
      return result.data;
    }
    return undefined;
  }

  if (denied || detail.error) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm">
          {text.detailError}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={reload}>
          {text.retry}
        </Button>
      </div>
    );
  }

  if (!detail.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {text.loadingDetail}
      </p>
    );
  }

  return (
    <DetailEditor
      language={props.language}
      data={detail.data}
      reload={reload}
      onClose={props.onClose}
      onAccessDenied={() => {
        setDenied(true);
        props.onAccessDenied();
      }}
    />
  );
}

export function Client(props: IComponentProps) {
  const text = labels(props.language);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState({ search: "", offset: 0 });
  const [widgetId, setWidgetId] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const searchTerm = search.trim();

  useEffect(() => {
    if (searchTerm === page.search) {
      return;
    }
    const timer = setTimeout(
      () => setPage({ search: searchTerm, offset: 0 }),
      300,
    );
    return () => clearTimeout(timer);
  }, [searchTerm, page.search]);

  const result = api.protectedWidgetAdminList({
    search: page.search || undefined,
    offset: page.offset,
    limit: pageSize,
  });
  const total = result.error ? undefined : result.data?.total;

  useEffect(() => {
    if (total !== undefined && page.offset > 0 && page.offset >= total) {
      const offset = Math.max(0, Math.ceil(total / pageSize) - 1) * pageSize;
      setPage({ search: page.search, offset });
    }
  }, [total, page.offset, page.search]);

  const open = useCallback((id: string, button: HTMLButtonElement) => {
    opener.current = button;
    setWidgetId(id);
  }, []);
  const close = useCallback(() => setWidgetId(null), []);

  return (
    <>
      <List
        language={props.language}
        data={result.error ? undefined : result.data}
        error={Boolean(result.error)}
        onRetry={() => void result.refetch()}
        search={search}
        onSearch={setSearch}
        offset={page.offset}
        pageSize={pageSize}
        onPage={(offset) => setPage({ search: page.search, offset })}
        onOpen={open}
      />
      <Sheet
        open={widgetId !== null}
        onOpenChange={(open) => {
          if (!open) {
            close();
          }
        }}
      >
        <SheetContent
          className="w-full space-y-5 overflow-y-auto sm:max-w-2xl"
          closeLabel={text.close}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) {
              event.preventDefault();
              opener.current.focus();
            }
          }}
        >
          <SheetHeader>
            <SheetTitle>{text.editor}</SheetTitle>
            <SheetDescription className="break-all">
              {text.widgetId} <span className="font-mono">{widgetId}</span>
            </SheetDescription>
          </SheetHeader>
          {widgetId ? (
            <DetailReader
              key={widgetId}
              widgetId={widgetId}
              language={props.language}
              onClose={close}
              onAccessDenied={() => void result.refetch()}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

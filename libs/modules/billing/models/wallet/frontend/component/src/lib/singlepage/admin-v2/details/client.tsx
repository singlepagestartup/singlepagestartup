"use client";

import { useAdminRecord } from "@sps/billing/models/wallet/sdk/client";
import { useCallback, useState } from "react";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const [pages, setPages] = useState<string[]>([]);
  const before = pages.at(-1);
  const query = useAdminRecord({
    id: props.walletId,
    ...(before && { params: { before } }),
  });
  const record = query.isSuccess ? query.data : undefined;
  const next = record?.nextCursor;
  const previousPage = useCallback(() => {
    setPages((current) => current.slice(0, -1));
  }, []);
  const nextPage = useCallback(() => {
    if (next) {
      setPages((current) =>
        current.at(-1) === before ? [...current, next] : current,
      );
    }
  }, [before, next]);

  return (
    <ChildComponent
      variant={props.variant}
      language={props.language}
      isServer={false}
      walletId={props.walletId}
      walletListHref={props.walletListHref}
      walletHref={props.walletHref}
      transactionHref={props.transactionHref}
      record={record}
      busy={query.isFetching}
      error={query.isError}
      pagination={{
        page: pages.length + 1,
        hasNext: Boolean(next),
        onPrevious: previousPage,
        onNext: nextPage,
      }}
    />
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { api as profileApi } from "@sps/social/models/profile/sdk/client";
import { authorDirectoryPageSize as limit } from "@sps/social/models/profile/sdk/model";
import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/social/relations/widgets-to-website-builder-module-widgets/frontend/component";
import { Component as ChildComponent } from "./ClientComponent";
import { Skeleton } from "./Skeleton";
import type { IClientReaderProps } from "./interface";

export function Component(props: IClientReaderProps) {
  const [page, setPage] = useState(0);
  const entries = profileApi.authorFind({
    params: { limit, offset: page * limit },
  });
  const count = profileApi.authorFindCount({});
  const total = count.data ?? 0;
  const pages = Math.max(1, Math.ceil(total / limit));
  useEffect(() => {
    if (count.data !== undefined && page >= pages) setPage(pages - 1);
  }, [count.data, page, pages]);
  const previous = useCallback(
    () => setPage((current) => Math.max(0, current - 1)),
    [],
  );
  const next = useCallback(
    () => setPage((current) => Math.min(pages - 1, current + 1)),
    [pages],
  );
  const retry = useCallback(() => {
    void entries.refetch();
    void count.refetch();
  }, [entries.refetch, count.refetch]);
  if (entries.isPending || count.isPending) return <Skeleton />;
  const failed =
    (entries.isError && !entries.data) ||
    (count.isError && count.data === undefined);
  return (
    <WidgetsToWebsiteBuilderModuleWidgets
      language={props.language}
      isServer={false}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: props.data.id }],
          },
          orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
        },
      }}
    >
      {({ data }) => (
        <ChildComponent
          widgetsToWebsiteBuilderModuleWidgets={data}
          data={props.data}
          language={props.language}
          variant={props.variant}
          className={props.className}
          entries={entries.data ?? []}
          page={page}
          pages={pages}
          total={total}
          fetching={entries.isFetching}
          failed={failed}
          onPrevious={previous}
          onNext={next}
          onRetry={retry}
        />
      )}
    </WidgetsToWebsiteBuilderModuleWidgets>
  );
}

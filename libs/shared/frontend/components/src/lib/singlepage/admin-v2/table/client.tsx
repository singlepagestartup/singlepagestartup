"use client";

import "client-only";

import { readerViewProps } from "../../reader/view-props";

import { factory } from "@sps/shared-frontend-client-api";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { Component as Skeleton } from "./Skeleton";
import { ReactNode, useCallback, useEffect, useMemo } from "react";
import { useTableContext } from "../table-controller/Context";
import { TableRowSelection } from "./TableRowSelection";

export function Component<
  M extends { id?: string },
  V,
  A extends {
    api: ReturnType<typeof factory<M>>;
    Skeleton?: ReactNode;
    Component: React.ComponentType<
      IComponentPropsExtended<M, V, IComponentProps<M, V>>
    >;
  },
  CP extends IComponentProps<M, V>,
>(props: CP & A) {
  const typedProps = props;
  const { Component: Child } = typedProps;

  const ctx = useTableContext();

  const {
    debouncedSearch = "",
    searchField = "id",
    offset = 0,
    limit = 100,
    selectedField = "id",
    deleted = false,
    setState,
  } = ctx ?? {};
  const { mutateAsync } = typedProps.api.delete();
  const deleteRow = useCallback(
    (id: string) => mutateAsync({ id }),
    [mutateAsync],
  );

  const params = useMemo(() => {
    const { deleted: _ignored, ...base } = typedProps.apiProps?.params ?? {};
    const query = deleted ? { ...base, deleted: "only" as const } : base;
    const jsonFields = ["title", "subtitle", "description"];
    const field = selectedField ?? searchField ?? "id";
    const value = debouncedSearch?.trim() ?? "";

    if (!value) {
      return {
        ...query,
        offset,
        limit,
      };
    }

    const searchFilters: any[] = [];

    if (field === "id") {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          value,
        );
      searchFilters.push({
        column: "id",
        method: isUuid ? "eq" : "ilike",
        value,
      });
    } else if (jsonFields.includes(field)) {
      searchFilters.push({
        column: field,
        method: "ilike",
        value: JSON.stringify({ ru: value, en: value }),
      });
    } else {
      searchFilters.push({
        column: field,
        method: "ilike",
        value,
      });
    }

    const filters = {
      and: [
        ...(typedProps.apiProps?.params?.filters?.and ?? []),
        ...searchFilters,
      ],
    };

    return {
      ...query,
      filters,
      offset,
      limit,
    };
  }, [
    typedProps.apiProps?.params,
    deleted,
    offset,
    limit,
    debouncedSearch,
    selectedField,
    searchField,
  ]);

  const countParams = useMemo(() => {
    const filters = "filters" in params ? params.filters : undefined;

    if (!filters && !deleted) {
      return;
    }

    return {
      ...(filters && { filters }),
      ...(deleted && { deleted: "only" as const }),
    };
  }, [params, deleted]);

  const {
    data: totalData,
    isLoading: isTotalLoading,
    isError: countError,
  } = typedProps.api.count({
    params: countParams,
    options: {
      ...typedProps.apiProps?.options,
      headers: {
        ...typedProps.apiProps?.options?.headers,
        "Cache-Control": "no-store",
      },
    },
  });
  const {
    data: records,
    isLoading,
    isError,
  } = typedProps.api.find({
    params,
    options: {
      ...typedProps.apiProps?.options,
      headers: {
        ...typedProps.apiProps?.options?.headers,
        "Cache-Control": "no-store",
      },
    },
  });
  const data = useMemo(
    () =>
      records?.filter(
        (row) => Boolean("deletedAt" in row && row.deletedAt) === deleted,
      ),
    [records, deleted],
  );
  const rowIds = useMemo(
    () => (data ?? []).flatMap(({ id }) => (id ? [id] : [])),
    [data],
  );

  useEffect(() => {
    if (typeof totalData !== "number" || !setState) {
      return;
    }

    setState((prev) => {
      return prev.total === totalData ? prev : { ...prev, total: totalData };
    });
  }, [totalData, setState]);

  if (isError || countError)
    return (
      <p role="alert">
        {props.language === "ru"
          ? "Не удалось загрузить список."
          : "Couldn’t load records."}
      </p>
    );
  if (isLoading || isTotalLoading || !data) {
    return typedProps.Skeleton ?? <Skeleton />;
  }

  return (
    <>
      {!deleted && <TableRowSelection rowIds={rowIds} onDelete={deleteRow} />}
      {deleted && !data.length && (
        <p
          role="status"
          className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground"
        >
          {props.language === "ru"
            ? "Нет удалённых записей"
            : "No deleted records"}
        </p>
      )}

      <Child {...readerViewProps(typedProps)} isServer={false} data={data} />
    </>
  );
}

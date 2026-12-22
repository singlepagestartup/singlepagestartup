"use client";

import "client-only";

import { Suspense, useEffect, useMemo, useState } from "react";
import { ErrorBoundary } from "@sps/ui-adapter";
import type { Provider as ApiProvider } from "@sps/shared-frontend-client-api";
import { useWatch } from "react-hook-form";
import type { ISelectReaderProps } from "./interface";
import { Component as Skeleton } from "./Skeleton";
import { readerViewProps } from "../../reader/view-props";

export function Component<M extends { id?: string }, V>(
  props: ISelectReaderProps<M, V>,
) {
  const { Component: Child, api } = props;
  const childProps = readerViewProps(props);
  const [searchValue, setSearchValue] = useState("");
  const [debouncedSearchValue, setDebouncedSearchValue] = useState("");
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const selectedValue = useWatch({
    control: childProps.form.control,
    name: childProps.formFieldName,
  });

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearchValue(searchValue);
    }, props.searchDebounceMs ?? 300);

    return () => clearTimeout(timeout);
  }, [searchValue, props.searchDebounceMs]);

  const baseParams = childProps.apiProps?.params ?? {};
  const normalizedSearch = debouncedSearchValue.trim();
  const searchField =
    props.searchField ||
    (typeof childProps.renderField === "string"
      ? childProps.renderField
      : "id");
  const parsedLimit = Number(baseParams?.limit);
  const limit = Number.isFinite(parsedLimit)
    ? parsedLimit
    : (childProps.limit ?? 100);

  const buildParams = (field?: string) => {
    const filters =
      baseParams?.filters &&
      typeof baseParams.filters === "object" &&
      Array.isArray((baseParams.filters as { and?: unknown[] }).and)
        ? ([...(baseParams.filters as { and: unknown[] }).and] as Array<{
            column: string;
            method: string;
            value: unknown;
          }>)
        : [];

    if (normalizedSearch && field) {
      filters.push({
        column: field,
        method: "ilike",
        value: normalizedSearch,
      });
    }

    return {
      ...baseParams,
      offset: 0,
      limit,
      ...(filters.length ? { filters: { and: filters } } : {}),
    };
  };

  const searchByIdEnabled =
    childProps.searchById !== false &&
    Boolean(normalizedSearch) &&
    searchField !== "id";
  const shouldPreferIdSearch =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      normalizedSearch,
    );

  const {
    data: dataProp,
    isLoading,
    isFetching,
  } = api.find({
    ...childProps.apiProps,
    params: buildParams(shouldPreferIdSearch ? "id" : searchField),
    reactQueryOptions: {
      placeholderData: (previousData: M[] | undefined) => previousData,
    },
  });

  const idSearchQuery = api.find({
    ...childProps.apiProps,
    params: buildParams("id"),
    reactQueryOptions: {
      enabled: searchByIdEnabled && !shouldPreferIdSearch,
    },
  });

  const selectedId =
    typeof selectedValue === "string" && selectedValue.length
      ? selectedValue
      : "";
  const selectedEntityQuery = api.findById({
    id: (selectedId || "__select-input-empty-id__") as any,
    reactQueryOptions: {
      enabled: Boolean(selectedId),
    },
  });

  useEffect(() => {
    if (!isLoading) {
      setHasLoadedOnce(true);
    }
  }, [isLoading]);

  const mergedData = useMemo(() => {
    const entities = new Map<string, M>();

    (dataProp || []).forEach((entity: any) => {
      if (entity?.id) {
        entities.set(entity.id, entity);
      }
    });

    if (searchByIdEnabled && !shouldPreferIdSearch) {
      (idSearchQuery.data || []).forEach((entity: any) => {
        if (entity?.id) {
          entities.set(entity.id, entity);
        }
      });
    }

    const selectedEntity = selectedEntityQuery.data;
    if (selectedEntity?.id) {
      entities.set(selectedEntity.id, selectedEntity);
    }

    return Array.from(entities.values());
  }, [
    dataProp,
    idSearchQuery.data,
    searchByIdEnabled,
    shouldPreferIdSearch,
    selectedEntityQuery.data,
  ]);

  if (!hasLoadedOnce && isLoading && !dataProp) {
    return props.Skeleton ?? <Skeleton />;
  }

  return (
    <Child
      {...childProps}
      isServer={false}
      data={mergedData}
      searchValue={searchValue}
      onSearchValueChange={setSearchValue}
      isSearching={isFetching || idSearchQuery.isFetching}
    />
  );
}

export function ClientSelectInput<M extends { id?: string }, V>({
  Provider,
  Skeleton: fallback,
  ...props
}: ISelectReaderProps<M, V> & { Provider: typeof ApiProvider }) {
  if (props.isServer) return null;
  return (
    <ErrorBoundary>
      <Suspense fallback={fallback ?? <Skeleton />}>
        <Provider>
          <Component {...props} Skeleton={fallback} />
        </Provider>
      </Suspense>
    </ErrorBoundary>
  );
}

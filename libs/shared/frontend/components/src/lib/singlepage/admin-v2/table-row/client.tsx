"use client";

import "client-only";

import { readerViewProps } from "../../reader/view-props";

import { factory } from "@sps/shared-frontend-client-api";
import { IComponentPropsExtended, IComponentProps } from "./interface";
import { Component as Skeleton } from "./Skeleton";
import { ReactNode } from "react";
import { useTableContext } from "../table-controller/Context";

export function Component<
  M extends { id: string },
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
  const dataId = typedProps.data.id;
  const deleted = useTableContext()?.deleted === true;

  if (!dataId) {
    return typedProps.Skeleton ?? <Skeleton />;
  }

  const { deleted: _ignored, ...params } = typedProps.apiProps?.params ?? {};
  const { data, isLoading, isError } = typedProps.api.findById({
    id: dataId,
    ...typedProps.apiProps,
    ...(deleted || typedProps.apiProps?.params
      ? { params: { ...params, ...(deleted && { deleted: "only" as const }) } }
      : {}),
  });

  if (
    isError ||
    (data && Boolean("deletedAt" in data && data.deletedAt) !== deleted)
  )
    return null;
  if (isLoading || !data) {
    return typedProps.Skeleton ?? <Skeleton />;
  }

  return (
    <Child {...readerViewProps(typedProps)} isServer={false} data={data} />
  );
}

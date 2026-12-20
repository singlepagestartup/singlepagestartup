"use client";

import "client-only";

import { readerViewProps } from "../../reader/view-props";

import {
  factory,
  RecordCreationProvider,
} from "@sps/shared-frontend-client-api";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { Component as Skeleton } from "./Skeleton";
import { ReactNode } from "react";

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
  const { Component: Child } = props;

  if (props.data?.id) {
    const { data, isLoading } = props.api.findById({
      id: props.data.id,
      ...props.apiProps,
    });

    if (isLoading || !data) {
      return props.Skeleton ?? <Skeleton />;
    }

    return (
      <RecordCreationProvider>
        <Child {...readerViewProps(props)} isServer={false} data={data} />
      </RecordCreationProvider>
    );
  }

  const route = props.id ? undefined : props.api.route;
  return (
    <RecordCreationProvider
      key={route}
      route={route}
      defaultPublicRead={props.defaultPublicRead}
    >
      <Child {...readerViewProps(props)} isServer={false} data={undefined} />
    </RecordCreationProvider>
  );
}

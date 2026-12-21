"use client";
import "client-only";

import {
  factory,
  type Provider as ApiProvider,
} from "@sps/shared-frontend-client-api";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { ReactNode, Suspense } from "react";
import { ErrorBoundary } from "@sps/ui-adapter";
import { Component as ChildComponent } from "./Component";
import { Component as Skeleton } from "./Skeleton";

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
  return <ChildComponent {...props} />;
}

interface IClientSelectInputProps<
  M extends { id?: string },
  V,
> extends IComponentProps<M, V> {
  Provider: typeof ApiProvider;
  api: ReturnType<typeof factory<M>>;
  Skeleton?: ReactNode;
  Component: React.ComponentType<
    IComponentPropsExtended<M, V, IComponentProps<M, V>>
  >;
}

export function ClientSelectInput<M extends { id?: string }, V>({
  Provider,
  Skeleton: fallback,
  ...props
}: IClientSelectInputProps<M, V>) {
  if (props.isServer) return null;

  return (
    <ErrorBoundary>
      <Suspense fallback={fallback ?? <Skeleton />}>
        <Provider>
          <ChildComponent<M, V> {...props} />
        </Provider>
      </Suspense>
    </ErrorBoundary>
  );
}

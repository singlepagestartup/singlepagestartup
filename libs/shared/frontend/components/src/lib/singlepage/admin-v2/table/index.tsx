import { ReactNode, Suspense } from "react";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { factory as serverFactory } from "@sps/shared-frontend-server-api";
import {
  Provider as ParentProvider,
  factory as clientFactory,
} from "@sps/shared-frontend-client-api";
import { ErrorBoundary } from "@sps/ui-adapter";
import { Component as Server } from "./server";
import { Component as Client } from "./client";
import { Component as Skeleton } from "./Skeleton";
import { Component as Error } from "./Error";
import { ScopedRelationTable } from "./relations";
import { Component as TableController } from "../table-controller/Component";
import { IComponentProps as ITableControllerComponentProps } from "../table-controller/interface";

type IFrameworkModeProps<M extends { id: string }, V> = IComponentProps<
  M,
  V
> & {
  Provider: typeof ParentProvider;
  Skeleton?: ReactNode;
  Component: React.ComponentType<
    IComponentPropsExtended<M, V, IComponentProps<M, V>>
  >;
  clientApi: ReturnType<typeof clientFactory<M>>;
  serverApi: ReturnType<typeof serverFactory<M>>;
} & Partial<ITableControllerComponentProps<M>>;

export function Component<M extends { id: string }, V>(
  props: IFrameworkModeProps<M, V>,
) {
  const Comp: React.ComponentType<any> = props.isServer ? Server : Client;
  const api = props.isServer ? props.serverApi : props.clientApi;
  const Provider = props.Provider;

  return (
    <ErrorBoundary fallback={<Error />}>
      <Suspense fallback={props.Skeleton ?? <Skeleton />}>
        <Provider>
          {props.relationTable ? (
            <ScopedRelationTable
              {...props.relationTable}
              useRecords={props.clientApi.find}
              useDelete={props.clientApi.delete}
            />
          ) : (
            <TableController
              records={props.clientApi}
              language={props.language}
              isServer={false}
              module={props.module}
              name={props.name}
              variant={props.variant}
              type={props.type}
              className={props.className}
              readOnly={props.readOnly}
              lookaheadPagination={props.lookaheadPagination}
              searchField={props.searchField}
              searchableFields={props.searchableFields}
              baseSearchableFields={props.baseSearchableFields}
              baseCount={props.baseCount}
              adminForm={props.adminForm}
            >
              <Comp {...props} api={api} />
            </TableController>
          )}
        </Provider>
      </Suspense>
    </ErrorBoundary>
  );
}

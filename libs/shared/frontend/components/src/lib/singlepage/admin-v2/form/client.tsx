"use client";

import "client-only";

import { readerViewProps } from "../../reader/view-props";

import {
  factory,
  RecordCreationProvider,
} from "@sps/shared-frontend-client-api";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { Component as Skeleton } from "./Skeleton";
import { ReactNode, useContext } from "react";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { EditorContext, EditorProvider, EditorUnavailable } from "./editor";

function SavedRecord<M extends { id: string }>({
  id,
  api,
  apiProps,
  children,
  fallback,
}: {
  id: string;
  api: ReturnType<typeof factory<M>>;
  apiProps: IComponentProps<M>["apiProps"];
  children: (data: M) => ReactNode;
  fallback: ReactNode;
}) {
  const editor = useContext(EditorContext);
  const { data, isLoading, error } = api.findById({ ...apiProps, id });
  if (isLoading) return fallback;
  if (editor) {
    const status = error && "status" in error ? error.status : undefined;
    if (
      !data ||
      data.id !== editor.id ||
      status === 401 ||
      status === 403 ||
      status === 404 ||
      (editor.canEdit && !editor.canEdit(data))
    ) {
      return <EditorUnavailable language={editor.language} />;
    }
    return (
      <EditorProvider<M> target={editor} useDelete={api.delete}>
        {children(data)}
      </EditorProvider>
    );
  }
  return data ? children(data) : fallback;
}

interface IClientReader<M extends { id: string }, V> {
  api: ReturnType<typeof factory<M>>;
  Skeleton?: ReactNode;
  Component: React.ComponentType<IComponentPropsExtended<M, V>>;
}

export function Component<M extends { id: string }, V>(
  props: IComponentProps<M, V> & IClientReader<M, V>,
) {
  const editor = useContext(EditorContext);
  const { Component: Child, api, data, Skeleton: fallback } = props;
  const view = readerViewProps(props);
  const submitProps = props.onSubmit
    ? { isServer: false as const, onSubmit: props.onSubmit }
    : { isServer: false as const, onSubmit: undefined };
  if (editor && (!UUID_VALUE_REGEX.test(editor.id) || data?.id !== editor.id)) {
    return <EditorUnavailable language={editor.language} />;
  }
  if (data?.id) {
    return (
      <RecordCreationProvider>
        <SavedRecord<M>
          key={data.id}
          id={data.id}
          api={api}
          apiProps={props.apiProps}
          fallback={fallback ?? <Skeleton />}
        >
          {(record) => <Child {...view} {...submitProps} data={record} />}
        </SavedRecord>
      </RecordCreationProvider>
    );
  }

  const route = props.id ? undefined : api.route;
  return (
    <RecordCreationProvider
      key={route}
      route={route}
      defaultPublicRead={props.defaultPublicRead}
    >
      <Child {...view} {...submitProps} data={data} />
    </RecordCreationProvider>
  );
}

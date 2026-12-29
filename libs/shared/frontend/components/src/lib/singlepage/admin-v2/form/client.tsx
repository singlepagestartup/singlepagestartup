"use client";

import "client-only";

import { readerViewProps } from "../../reader/view-props";

import {
  factory,
  RecordCreationProvider,
} from "@sps/shared-frontend-client-api";
import { IComponentProps, IComponentPropsExtended } from "./interface";
import { Component as Skeleton } from "./Skeleton";
import { AdminInitialRelations } from "./relations";
import { ReactNode, useContext } from "react";
import {
  canEditEditorRecord,
  matchesEditorRecord,
  EditorContext,
  EditorProvider,
  EditorUnavailable,
} from "./editor";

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
  const initial = useContext(AdminInitialRelations);
  const { data, isLoading, error } = api.findById({ ...apiProps, id });
  if (isLoading) return fallback;
  if (editor) {
    if (!canEditEditorRecord(editor, data, error)) {
      return <EditorUnavailable language={editor.language} />;
    }
    return (
      <EditorProvider<M> target={editor} useDelete={api.delete}>
        {children(data)}
      </EditorProvider>
    );
  }
  if (initial?.id === id && (!data || error))
    return (
      <div role="alert" className="space-y-2 p-6 text-sm">
        <p>Record unavailable.</p>
        <p className="break-all text-xs text-muted-foreground">{id}</p>
      </div>
    );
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
  if (editor && !matchesEditorRecord(editor, data?.id)) {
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

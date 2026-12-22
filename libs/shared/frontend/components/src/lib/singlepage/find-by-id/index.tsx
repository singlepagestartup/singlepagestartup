import type { ComponentType, ReactNode } from "react";
import { Component as Reader } from "../reader";
import type {
  IClientReaderProps,
  IComponentProps,
  IServerReaderProps,
} from "./interface";

export function Component<M, V>(
  props: IComponentProps<M, V> & {
    Client: ComponentType<IClientReaderProps<M>>;
    Server: ComponentType<IServerReaderProps<M>>;
    Provider: ComponentType<{ children: ReactNode }>;
  },
) {
  const { id, isServer, language, skeleton, children } = props;

  if (!id) {
    return null;
  }

  if (isServer) {
    return (
      <Reader
        Component={props.Server}
        Provider={props.Provider}
        componentProps={{ id, isServer, language, skeleton, children }}
      />
    );
  }

  return (
    <Reader
      Component={props.Client}
      Provider={props.Provider}
      componentProps={{
        id,
        isServer,
        language,
        skeleton,
        children,
        set: props.set,
      }}
    />
  );
}

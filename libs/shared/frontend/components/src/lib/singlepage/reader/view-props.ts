interface IReaderBindings {
  api?: unknown;
  clientApi?: unknown;
  serverApi?: unknown;
  Provider?: unknown;
  Component?: unknown;
  Skeleton?: unknown;
}

/** Retain the variant's public inputs and remove the shared reader's bindings. */
export function readerViewProps<P extends object>(props: P) {
  const {
    api: _api,
    clientApi: _clientApi,
    serverApi: _serverApi,
    Provider: _Provider,
    Component: _component,
    Skeleton: _skeleton,
    ...viewProps
  } = props as P & IReaderBindings;
  return viewProps;
}

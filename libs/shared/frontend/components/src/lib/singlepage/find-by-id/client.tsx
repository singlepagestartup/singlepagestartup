import "client-only";

import { useEffect } from "react";
import type { factory } from "@sps/shared-frontend-client-api";
import type { IClientReaderProps } from "./interface";

export function Component<M>(
  props: IClientReaderProps<M> & {
    api: Pick<ReturnType<typeof factory<M>>, "findById">;
  },
) {
  const { api, id, children, set, skeleton } = props;
  const { data: record, isFetching, isLoading, isError } = api.findById({ id });
  const data = isError ? undefined : record;

  useEffect(() => {
    set?.(data);
  }, [data, set]);

  if (isLoading || (isFetching && !data)) {
    return skeleton ?? null;
  }

  return children?.({ data }) ?? null;
}

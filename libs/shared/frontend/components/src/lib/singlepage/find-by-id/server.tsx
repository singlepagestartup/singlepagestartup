import "server-only";

import type { factory } from "@sps/shared-frontend-server-api";
import type { IServerReaderProps } from "./interface";

export async function Component<M>(
  props: IServerReaderProps<M> & {
    api: Pick<ReturnType<typeof factory<M>>, "findById">;
  },
) {
  const { api, id, children } = props;

  if (!id) {
    return null;
  }

  const data = await api.findById({ id }).catch((error: unknown) => {
    if (
      error &&
      typeof error === "object" &&
      "status" in error &&
      [401, 403, 404].includes(Number(error.status))
    ) {
      return undefined;
    }
    throw error;
  });
  return data ? (children?.({ data }) ?? null) : null;
}

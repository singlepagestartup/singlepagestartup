import {
  type NextRequestOptions,
  responsePipe,
  transformResponseItem,
  UUID_VALUE_REGEX,
} from "@sps/shared-utils";

export interface IRestoreProps {
  id: string;
  deletedAt: Date | string;
  options?: Partial<NextRequestOptions>;
}
export interface IDestroyProps extends IRestoreProps {
  confirm: true;
}
export interface IDestroyResult {
  id: string;
  destroyed: true;
}
interface ITarget {
  host: string;
  route: string;
}

async function change<T>(
  operation: "restore" | "destroy",
  props: IRestoreProps & ITarget,
) {
  if (!UUID_VALUE_REGEX.test(props.id)) {
    throw new Error("Invalid record ID");
  }
  const { next: _readCache, ...options } = props.options ?? {};
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  const res = await fetch(
    `${props.host}${props.route}/trash/${props.id}${operation === "restore" ? "/restore" : ""}`,
    {
      credentials: "include",
      ...options,
      method: operation === "restore" ? "POST" : "DELETE",
      cache: "no-store",
      headers,
      body: JSON.stringify({
        deletedAt: props.deletedAt,
        ...(operation === "destroy" ? { confirm: true } : {}),
      }),
    },
  );
  const result = await responsePipe<{ data: T }>({ res });
  return transformResponseItem<T>(result);
}

export function restore<T>(props: IRestoreProps & ITarget) {
  return change<T>("restore", props);
}

export function destroy(props: IDestroyProps & ITarget) {
  if (props.confirm !== true) {
    throw new Error("Permanent removal requires confirmation");
  }
  return change<IDestroyResult>("destroy", props);
}

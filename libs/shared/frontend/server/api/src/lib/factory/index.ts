import { serverRequestOptions } from "./request-options";
import {
  actions,
  IFindByIdProps,
  IFindProps,
  ICountProps,
  IUpdateProps,
  ICreateProps,
  IDeleteProps,
  IFindOrCreateProps,
  IBulkCreateProps,
  IBulkUpdateProps,
} from "@sps/shared-frontend-api";

export interface IPopulateProps extends Pick<
  IFindProps,
  "options" | "catchErrors"
> {
  params?: {
    filters?: {
      and?: { column: string; method: string; value: unknown }[];
      or?: { column: string; method: "eq"; value: string }[];
    };
    orderBy?: { and: { column: string; method: "asc" | "desc" }[] };
    limit?: number;
    offset?: number;
  };
}

export interface IFactoryProps {
  route: string;
  host: string;
  params?:
    | IFindByIdProps["params"]
    | IFindProps["params"]
    | ICountProps["params"]
    | IUpdateProps["params"]
    | ICreateProps["params"]
    | IDeleteProps["params"]
    | IBulkCreateProps["params"]
    | IBulkUpdateProps["params"];
  options?:
    | IFindByIdProps["options"]
    | IFindProps["options"]
    | ICountProps["options"]
    | IUpdateProps["options"]
    | ICreateProps["options"]
    | IDeleteProps["options"]
    | IBulkCreateProps["options"]
    | IBulkUpdateProps["options"];
}

export function factory<T>(params: IFactoryProps) {
  function requestOptions(props?: { options?: IFactoryProps["options"] }) {
    const options =
      props && Object.hasOwn(props, "options") ? props.options : params.options;
    return serverRequestOptions(params.host, options);
  }
  const api = {
    findById: async (
      props: Omit<IFindByIdProps, "model" | "route" | "host">,
    ) => {
      return await actions.findById<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        id: props.id,
        route: params.route,
        host: params.host,
      });
    },
    find: async (props?: Omit<IFindProps, "model" | "route" | "host">) => {
      return await actions.find<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        catchErrors: props?.catchErrors,
        route: params.route,
        host: params.host,
      });
    },
    populate: async <TFields extends object = Record<string, unknown>>(
      props?: IPopulateProps,
    ) => {
      const query =
        props && Object.hasOwn(props, "params") ? props.params : params.params;
      const options = requestOptions(props);
      const headers = new Headers(options?.headers);
      headers.delete("Cache-Control");
      headers.delete("X-SPS-Query-Tag");

      return await actions.find<T & TFields>({
        host: params.host,
        route: `${params.route}/populate`,
        params: query && {
          filters: query.filters,
          orderBy: query.orderBy,
          limit: query.limit,
          offset: query.offset,
        },
        options: {
          ...options,
          method: "GET",
          body: undefined,
          credentials: "omit",
          headers: {
            ...Object.fromEntries(headers),
            "Cache-Control": "no-store",
          },
          cache: "no-store",
          next: { revalidate: 0, tags: [] },
        },
        catchErrors: props?.catchErrors,
      });
    },
    count: async (props?: Omit<ICountProps, "model" | "route" | "host">) => {
      return await actions.count({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        catchErrors: props?.catchErrors,
        route: params.route,
        host: params.host,
      });
    },
    update: async (props: Omit<IUpdateProps, "model" | "route" | "host">) => {
      return await actions.update<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        id: props.id,
        data: props.data,
        route: params.route,
        host: params.host,
      });
    },
    create: async (props: Omit<ICreateProps, "model" | "route" | "host">) => {
      return await actions.create<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        data: props.data,
        route: params.route,
        host: params.host,
      });
    },
    findOrCreate: async (
      props: Omit<IFindOrCreateProps, "model" | "route" | "host">,
    ) => {
      return await actions.findOrCreate<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        data: props.data,
        route: params.route,
        host: params.host,
      });
    },
    delete: async (props: Omit<IDeleteProps, "model" | "route" | "host">) => {
      return await actions.delete<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        id: props.id,
        route: params.route,
        host: params.host,
      });
    },
    bulkCreate: async (
      props: Omit<IBulkCreateProps, "model" | "route" | "host">,
    ) => {
      return await actions.bulkCreate<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        data: props.data,
        route: params.route,
        host: params.host,
      });
    },
    bulkUpdate: async (
      props: Omit<IBulkUpdateProps, "model" | "route" | "host">,
    ) => {
      return await actions.bulkUpdate<T>({
        params:
          props && Object.hasOwn(props, "params")
            ? props.params
            : params.params,
        options: requestOptions(props),
        tag: props?.tag,
        revalidate: props?.revalidate,
        data: props.data,
        route: params.route,
        host: params.host,
      });
    },
  };

  return api;
}

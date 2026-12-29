import { readNext } from "./read-next";
import { serverRequestOptions } from "./request-options";
import {
  actions,
  IFindByIdProps,
  IFindProps,
  ICountProps,
  IUpdateProps,
  ICreateProps,
  IDeleteProps,
  type IRestoreProps,
  type IDestroyProps,
  IFindOrCreateProps,
  IBulkCreateProps,
  IBulkUpdateProps,
} from "@sps/shared-frontend-api";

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
  // API-internal SDK calls have their own trace and never use the Host cache.
  const transport: [read?: typeof readNext] =
    process.env.NEXT_RUNTIME === "nodejs" ? [readNext] : [];
  const api = {
    findById: async (
      props: Omit<IFindByIdProps, "model" | "route" | "host">,
    ) => {
      return await actions.findById<T>(
        {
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
        },
        ...transport,
      );
    },
    find: async (props?: Omit<IFindProps, "model" | "route" | "host">) => {
      return await actions.find<T>(
        {
          metadataOnly: props?.metadataOnly,
          onCollectionRead: props?.onCollectionRead,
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
        },
        ...transport,
      );
    },
    count: async (props?: Omit<ICountProps, "model" | "route" | "host">) => {
      return await actions.count(
        {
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
        },
        ...transport,
      );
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
        cascade: props.cascade,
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
    restore: async (props: IRestoreProps) => {
      return actions.restore<T>({
        ...props,
        host: params.host,
        route: params.route,
        options: requestOptions(props),
      });
    },
    destroy: async (props: IDestroyProps) => {
      return actions.destroy({
        ...props,
        host: params.host,
        route: params.route,
        options: requestOptions(props),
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

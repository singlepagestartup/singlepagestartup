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
    /** @summary Read one record by its ID with the caller's access to this entity. */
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
    /** @summary List records with optional filters, sort order and pagination. Use findById to read a specific ID. */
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
    /** @summary Count records matching the supplied filters without fetching the rows. */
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
    /** @summary Change fields of one existing record by ID through its direct CRUD route. */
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
    /** @summary Insert one record through the entity's direct CRUD route. Use a scoped Subject method when creation must establish ownership. */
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
    /** @summary Return a matching record or create it from the supplied data if absent. This operation can write. */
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
    /** @summary Move a record to the trash by ID. Check dependent records before requesting cascade. */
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
    /** @summary Recover a record from the trash using its ID and the deletion timestamp of the version to restore. */
    restore: async (props: IRestoreProps) => {
      return actions.restore<T>({
        ...props,
        host: params.host,
        route: params.route,
        options: requestOptions(props),
      });
    },
    /** @summary Permanently remove a record from the trash. Confirm the deletion timestamp and request explicit confirmation first. */
    destroy: async (props: IDestroyProps) => {
      return actions.destroy({
        ...props,
        host: params.host,
        route: params.route,
        options: requestOptions(props),
      });
    },
    /** @summary Create multiple records of this entity from a batch of field values. Direct create permissions apply. */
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
    /** @summary Update several records of this entity in one batch using their IDs and changed fields. */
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

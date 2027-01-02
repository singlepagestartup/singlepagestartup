import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
  type IThreadMetadataNamespaceUpdate,
} from "@sps/social/models/thread/sdk/model";

export type IProps = {};

export type IResult = {};

const crud = factory<IModel>({
  route,
  host: serverHost,
  options,
  params: query,
});

export const api = {
  ...crud,
  /** @summary Replace one namespace of thread metadata only if its current value matches expectedValue. Other namespaces are preserved. */
  updateMetadataNamespace: async (
    props: Omit<Parameters<typeof crud.update>[0], "data"> &
      IThreadMetadataNamespaceUpdate,
  ): Promise<IModel | null> => {
    const { namespace, expectedValue, value, ...request } = props;
    const updatedRecord = await crud.update({
      ...request,
      data: {
        metadataNamespaceUpdate: {
          namespace,
          expectedValue: expectedValue ?? null,
          value,
        },
      } as unknown as Partial<IModel>,
    });

    return updatedRecord ?? null;
  },
};

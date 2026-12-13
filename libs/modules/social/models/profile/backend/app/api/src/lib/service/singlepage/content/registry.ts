import type {
  IContentChildRef,
  IContentModel,
  IContentReadContext,
  IContentRecord,
  IContentSdk,
} from "@sps/shared-backend-api";
import {
  authorDirectoryPageSize,
  authorDirectoryPath,
  type IAuthorSummary,
} from "@sps/social/models/profile/sdk/model";
import { api } from "@sps/social/models/profile/sdk/server";

export const authorSource = "social/models/profile";
const authorVariant = "author";

function authorRecord({ id, title, subtitle, description }: IAuthorSummary) {
  return { id, title, subtitle, description, variant: authorVariant };
}

const authorApi = {
  async find(props) {
    const limit = props?.params?.limit ?? authorDirectoryPageSize;
    const offset = props?.params?.offset ?? 0;
    const rows = await api.authorFind({
      options: props?.options,
      params: { limit, offset },
    });
    return rows.map(authorRecord);
  },
  async findById({ id, options }) {
    const author = await api.authorFindById({ id, options });
    return author ? authorRecord(author) : undefined;
  },
} satisfies IContentSdk;

export async function authors(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  const rows: IContentRecord[] = await context.find(authorApi.find, {
    module: "social",
    params: { offset: 0 },
    variants: [authorVariant],
    limit: authorDirectoryPageSize,
  });
  return rows.map(({ id }) => ({ source: authorSource, id, view: "card" }));
}

export async function productAuthors(
  context: IContentReadContext,
  productId: string,
): Promise<IContentChildRef[]> {
  const rows = await context.find(
    async (props) => {
      const entries = await api.authorFind({
        options: props?.options,
        params: {
          ecommerceModuleProductId: productId,
          limit: props?.params?.limit,
        },
      });
      return entries.map(authorRecord);
    },
    { module: "social", variants: [authorVariant], limit: 20 },
  );
  return rows.map(({ id }) => ({ source: authorSource, id, view: "link" }));
}

export const content = {
  api: authorApi,
  requireExactRead: true,
  routeSource: "social.profiles",
  async search({ after, limit, signal }) {
    const rows = await api.authorFind({
      params: { after, limit },
      options: {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        headers: { "Cache-Control": "no-store", "X-SPS-Consistency": "1" },
        signal,
      },
    });
    return rows.map(authorRecord);
  },
  variants: {
    [authorVariant]: {
      fields: { title: 1, paragraphs: ["subtitle", "description"] },
      card: {
        link: { path: authorDirectoryPath, segmentField: "id" },
        paragraphs: ["subtitle", "description"],
      },
      link: { link: { path: authorDirectoryPath, segmentField: "id" } },
    },
  },
} satisfies IContentModel;

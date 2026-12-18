import type { IContentReadContext } from "@sps/shared-frontend-api";
import {
  authorDirectoryPageSize,
  type IAuthorDetail,
} from "@sps/social/models/profile/sdk/model";
import { api } from "@sps/social/models/profile/sdk/server";
import { authors, authorSource, productAuthors } from "./helpers";
import { content } from "./variants";

const author: IAuthorDetail = {
  id: "published-author",
  title: { en: "Public Author" },
  subtitle: { en: "Writer" },
  description: { en: "Public biography" },
  avatar: null,
  products: [],
  articles: [],
  productCount: 0,
  articleCount: 0,
};
const options = { credentials: "omit" as const };

afterEach(() => {
  jest.restoreAllMocks();
});

it("uses the guest author SDK and projects fields without exposing the underlying Profile", async () => {
  const rawProfile = jest.spyOn(api, "findById");
  const publicAuthor = jest
    .spyOn(api, "authorFindById")
    .mockResolvedValue(author);
  const projected = await content.api.findById({ id: author.id, options });
  expect(projected).toEqual({
    id: author.id,
    variant: "author",
    title: author.title,
    subtitle: author.subtitle,
    description: author.description,
  });
  expect(publicAuthor).toHaveBeenCalledWith({ id: author.id, options });
  publicAuthor.mockResolvedValue(null);
  await expect(
    content.api.findById({ id: "private-profile", options }),
  ).resolves.toBeUndefined();
  expect(rawProfile).not.toHaveBeenCalled();
});

it("uses the same first page as the author directory and scopes bylines to the current product", async () => {
  const readAuthors = jest.spyOn(api, "authorFind").mockResolvedValue([author]);
  const context = {
    pathname: "/authors",
    language: "en",
    routeRecord: () => undefined,
    find: async (read, query) => {
      const result = await read({
        options,
        params: { ...query.params, limit: query.limit },
      });
      return result as Awaited<ReturnType<IContentReadContext["find"]>>;
    },
    read: jest.fn(),
  } satisfies IContentReadContext;

  await expect(authors(context)).resolves.toEqual([
    { source: authorSource, id: author.id, view: "card" },
  ]);
  expect(readAuthors).toHaveBeenCalledWith({
    options,
    params: { limit: authorDirectoryPageSize, offset: 0 },
  });
  await expect(productAuthors(context, "product")).resolves.toEqual([
    { source: authorSource, id: author.id, view: "link" },
  ]);
  expect(readAuthors).toHaveBeenLastCalledWith({
    options,
    params: { ecommerceModuleProductId: "product", limit: 20 },
  });
});

it("enumerates only public author records for search using the requested cursor", async () => {
  const readAuthors = jest.spyOn(api, "authorFind").mockResolvedValue([author]);
  const rawProfile = jest.spyOn(api, "find");
  const signal = new AbortController().signal;
  await expect(
    content.search({
      after: "17c22db6-6aaf-4d7d-902d-231546498b49",
      limit: 1,
      signal,
    }),
  ).resolves.toEqual([
    expect.objectContaining({ id: author.id, variant: "author" }),
  ]);
  expect(readAuthors).toHaveBeenCalledWith({
    params: { after: "17c22db6-6aaf-4d7d-902d-231546498b49", limit: 1 },
    options: expect.objectContaining({
      credentials: "omit",
      cache: "no-store",
      signal,
    }),
  });
  expect(rawProfile).not.toHaveBeenCalled();
});

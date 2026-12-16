/**
 * BDD Suite: publication deletion in the Subject SDK.
 * Given: an author has an article open in both the workspace and Blog readers.
 * When: the author deletes that article through the signed-in session.
 * Then: the readers drop its detail and keep the other articles.
 */
import { route as articles } from "@sps/blog/models/article/sdk/model";
import {
  clientHost,
  publicationWorkspacePath,
  publicationsPath,
} from "@sps/rbac/models/subject/sdk/model";
import {
  consistencyQueryKey,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { deletePublication } from "./publications";

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: jest.requireActual(
    "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/blog-module/publications",
  ),
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  saturateHeaders: () => ({ Authorization: "Bearer author" }),
}));

afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
});

it("deletes through the signed-in Subject and drops only that article from workspace and Blog readers", async () => {
  const profile = { id: "owner", socialModuleProfileId: "profile" };
  const selection = { ...profile, articleId: "first" };
  const first = { id: selection.articleId };
  const second = { id: "second" };
  const key = (path: string) =>
    consistencyQueryKey(path, undefined, clientHost);
  const list = key(publicationWorkspacePath(profile));
  const detail = key(publicationWorkspacePath(selection));
  const blogDetail = key(`${articles}/${first.id}`);
  const workspace = { articles: [first, second], article: null };
  queryClient.setQueryData(list, workspace);
  queryClient.setQueryData(detail, {
    ...workspace,
    article: { ...first, description: "private" },
  });
  queryClient.setQueryData(key(articles), [first, second]);
  queryClient.setQueryData(blogDetail, first);
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data: first }));
  await expect(deletePublication(selection)).resolves.toEqual(first);
  expect(fetch).toHaveBeenCalledWith(
    clientHost + publicationsPath(profile, first.id),
    expect.objectContaining({
      method: "DELETE",
      cache: "no-store",
      body: undefined,
    }),
  );
  expect(
    new Headers(fetch.mock.calls[0][1]?.headers).get("Authorization"),
  ).toBe("Bearer author");
  for (const workspaceKey of [list, detail]) {
    expect(queryClient.getQueryData(workspaceKey)).toEqual({
      articles: [second],
      article: null,
    });
  }
  expect(queryClient.getQueryData(key(articles))).toEqual([second]);
  expect(queryClient.getQueryData(blogDetail)).toBeUndefined();
});

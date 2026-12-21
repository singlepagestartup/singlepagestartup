/** @jest-environment jsdom */
/**
 * BDD Suite: publication deletion in the Subject SDK.
 * Given: an author has an article open in both the workspace and Blog readers.
 * When: the author deletes that article through the signed-in session.
 * Then: the readers drop its detail and keep the other articles.
 */
import { renderHook, waitFor } from "@testing-library/react";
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
import { deletePublication, publicationWorkspace } from "./publications";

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
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ data: first }), {
      headers: { "Content-Type": "application/json" },
    }),
  );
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

it("clears a warmed private detail when its exact grant has been revoked", async () => {
  const selection = {
    id: "owner",
    socialModuleProfileId: "profile",
    articleId: "first",
  };
  const key = consistencyQueryKey(
    publicationWorkspacePath(selection),
    undefined,
    clientHost,
  );
  queryClient.setQueryData(key, {
    profiles: [],
    articles: [{ id: "first" }],
    article: { id: "first", description: "private" },
  });
  jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ message: "Publication is unavailable" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    }),
  );
  const { result, unmount } = renderHook(() => publicationWorkspace(selection));
  await waitFor(() =>
    expect(result.current.error).toMatchObject({ status: 404 }),
  );
  expect(result.current.data).toBeUndefined();
  expect(queryClient.getQueryData(key)).toBeUndefined();
  unmount();
});

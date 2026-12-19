/**
 * BDD Suite: public Page URL enumeration modes.
 * Given: a Page service that provides public and noindex URLs.
 * When: a Host requests the available routes with or without the indexing option.
 * Then: the controller selects the requested mode and preserves the response contract.
 */
import { Hono } from "hono";
import { Handler } from "./index";
import type { Service } from "../../../service";

const publicPage = { url: "/article", pageId: "article", variant: "default" };
const noindexPage = { url: "/login", pageId: "login", variant: "noindex" };

it.each([
  ["", false],
  ["?indexableOnly=false", false],
  ["?indexableOnly=true", true],
] as const)(
  "enumerates the selected Page routes for /urls%s",
  async (query, indexableOnly) => {
    const urls = jest.fn(async (options: { indexableOnly: boolean }) =>
      options.indexableOnly ? [publicPage] : [publicPage, noindexPage],
    );
    const handler = new Handler({ urls } as unknown as Service);
    const app = new Hono();
    app.get("/urls", (c) => handler.execute(c, undefined));

    const response = await app.request("/urls" + query);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { urls: indexableOnly ? [publicPage] : [publicPage, noindexPage] },
    });
    expect(urls).toHaveBeenCalledWith({ indexableOnly });
  },
);

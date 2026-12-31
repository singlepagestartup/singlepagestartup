import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  hostPages,
  matchHostPage,
  storyHref,
} from "../../apps/studio/modules/host/page/singlepage/framework/routes";
import {
  resolveFrameworkLink,
  workspaceLinks,
} from "../../apps/studio/modules/host/page/singlepage/framework/navigation";

test("each visible Host page has one canonical Studio story and no stale URL", () => {
  const dir = resolve(
    import.meta.dir,
    "../../libs/modules/host/models/page/backend/repository/database/src/lib/data",
  );
  const paths = readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .map((file) => JSON.parse(readFileSync(resolve(dir, file), "utf8")))
    .filter((page) => !page.hidden && !page.deletedAt)
    .map((page) => page.url)
    .sort();
  expect(Object.keys(hostPages).sort()).toEqual(paths);
  expect(new Set(Object.values(hostPages)).size).toBe(paths.length);
  for (const path of paths) {
    expect(matchHostPage(path.replace(/\[[^\]]+\]/g, "example"))).toBe(path);
  }
  for (const item of workspaceLinks)
    expect(hostPages[item.path]).toBe(item.story + "--default");
});

test("more specific nested pages win, and authentication secrets stay out of story links", () => {
  const store = "/ecommerce/stores/[ecommerce.stores.slug]";
  for (const key of ["new", "categories", "attributes", "attribute-keys"]) {
    expect(matchHostPage("/ecommerce/stores/example/products/" + key)).toBe(
      store + "/products/" + key,
    );
  }
  expect(matchHostPage("/ecommerce/stores/example/crm/funnels/new")).toBe(
    store + "/crm/funnels/new",
  );
  expect(matchHostPage("/ecommerce/stores//products")).toBeUndefined();
  for (const path of [
    "/rbac/subject/authentication/select-method",
    "/rbac/subject/authentication/email-and-password",
    "/rbac/subject/authentication/email-and-password/forgot-password",
    "/rbac/subject/authentication/email-and-password/reset-password",
  ] as const) {
    expect(
      resolveFrameworkLink("/ru" + path + "/?code=private#section"),
    ).toEqual({ href: storyHref(hostPages[path]), target: "_top" });
  }
  expect(resolveFrameworkLink("/en/social/chats/test/threads/123")).toEqual({
    href: storyHref(
      hostPages["/social/chats/[social.chats.id]/threads/[social.threads.id]"],
    ),
    target: "_top",
  });
  for (const path of [
    "#part",
    "https://example.org/",
    "/framework/modules/unknown",
    "/crm/workspace/unknown",
  ])
    expect(resolveFrameworkLink(path)).toBe(path);
});

/** BDD Scenario: built stories are addressable from the same directory as the Host URLs. */
test.if(Boolean(process.env.SPS_STUDIO_URL))(
  "the built index contains every registered Host destination",
  async () => {
    const root = process.env.SPS_STUDIO_URL!;
    const { adminStory, storyPrefix } =
      await import("../../apps/studio/modules/host/page/singlepage/framework/routes");
    const response = await fetch(new URL("index.json", root));
    expect(response.ok).toBe(true);
    const { entries } = (await response.json()) as {
      entries: Record<string, { type: string }>;
    };
    for (const id of [
      "modules-host-routes--all",
      ...[...Object.values(hostPages), adminStory].map(
        (story) => storyPrefix + story,
      ),
    ])
      expect(entries[id]?.type, id).toBe("story");
  },
);

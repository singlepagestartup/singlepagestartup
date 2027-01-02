import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  hostPages,
  checkoutPages,
  moneyPaths,
  profilePages,
  matchHostPage,
  storyHref,
} from "../../apps/studio/modules/host/page/singlepage/framework/routes";
import {
  resolveFrameworkLink,
  workspaceLinks,
} from "../../apps/studio/modules/host/page/singlepage/framework/navigation";

// These URLs have no independent page example. Keep the exclusion list
// explicit so a new Host URL still requires a decision about its story.
const withoutStory = [
  "/.well-known/appspecific/com.chrome.devtools.json",
  "/404",
  "/about",
  "/authors",
  "/blog/new",
  "/materials-processing",
  "/rbac/subject/authentication/logout",
];
test("each visible Host URL is accounted for once, including non-story URLs", () => {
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
  expect([...Object.keys(hostPages), ...withoutStory].sort()).toEqual(paths);
  expect(hostPages["/framework/modules/billing"]).toBe(
    hostPages["/blog/articles/[blog.articles.slug]"],
  );
  expect(hostPages["/framework/modules/agent"]).toBe(
    hostPages["/framework/modules/billing"],
  );
  expect(hostPages["/rbac/subjects/publications/[social.profiles.id]"]).toBe(
    hostPages["/rbac/subjects/publications"],
  );
  for (const path of Object.keys(hostPages)) {
    expect(matchHostPage(path.replace(/\[[^\]]+\]/g, "example"))).toBe(path);
  }
  for (const item of workspaceLinks)
    expect(hostPages[matchHostPage(item.path)!]).toBe(item.story + "--default");
});

test("Money and checkout have independent routes and preserve existing billing links", () => {
  for (const [view, path] of Object.entries(moneyPaths)) {
    const suffix = view === "list" ? "default" : view;
    const url = path
      .replace("[billing.wallets.id]", "7819")
      .replace("[billing.transactions.id]", "0418");
    const args =
      view === "list"
        ? ""
        : "&args=walletId:7819" +
          (view === "transaction" ? ";transactionId:0418" : "");
    expect(resolveFrameworkLink(url)).toEqual({
      href: storyHref("rbac-module-subject-me-money--" + suffix) + args,
      target: "_top",
    });
  }
  expect(
    resolveFrameworkLink("/rbac/subjects/billing-module/wallets/4821/transfer"),
  ).toEqual(resolveFrameworkLink("/rbac/subjects/money/4821/transfer"));
  expect(resolveFrameworkLink("/rbac/subjects/money/wallets")).toEqual(
    resolveFrameworkLink(moneyPaths.list),
  );
  for (const [path, story] of Object.entries(checkoutPages)) {
    expect(Object.hasOwn(profilePages, path)).toBe(false);
    expect(resolveFrameworkLink(path)).toEqual({
      href: storyHref(story),
      target: "_top",
    });
  }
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
  expect(
    resolveFrameworkLink("/ru/rbac/subject/authentication/logout"),
  ).toEqual({
    href: storyHref(hostPages["/"]),
    target: "_top",
  });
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
      entries: Record<
        string,
        { type: string; title: string; name: string; tags: string[] }
      >;
    };
    for (const [id, entry] of Object.entries(entries)) {
      if (!entry.title.startsWith("Modules/")) continue;
      expect(entry.title + entry.name, id).not.toMatch(/[а-яё]/i);
      expect(id).not.toMatch(
        /modules-host-routes--|public-pages--|--logged-out$|wallets-preview--/,
      );
      if (id.startsWith(storyPrefix)) expect(entry.type, id).toBe("story");
    }
    const rootTitle = "Modules/Host/Page/Singlepage/";
    const visible = Object.values(entries).filter(
      (entry) => entry.tags.includes("dev") && entry.type === "story",
    );
    const seen = new Set<string>();
    for (const entry of visible.filter((entry) =>
      entry.title.startsWith("Modules/"),
    )) {
      const key = entry.title + "/" + entry.name;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
      expect(entry.name, entry.title).not.toMatch(
        /^(English|Russian|Long Values|Long Names?|Long Text)$/,
      );
      expect(entry.title).not.toMatch(/\/(Detail|Token|Legal|Framework)(\/|$)/);
    }
    function names(path: string) {
      return visible
        .filter((entry) => entry.title === rootTitle + path)
        .map((entry) => entry.name)
        .sort();
    }
    for (const path of [
      "Blog/Article/Overview",
      "Blog/Category/Overview",
      "RBAC/Subject/Me/Authentication/Registration",
    ])
      expect(names(path), path).toEqual(["Default"]);
    expect(names("Ecommerce/Product/Overview")).toEqual([
      "Default Deposit",
      "Default Physical Product",
      "Default Service",
    ]);
    expect(entries[storyPrefix + "admin-dashboard--default"].title).toBe(
      rootTitle + "Admin/Dashboard",
    );
    expect(
      entries[storyPrefix + "blog-module-article-find--default"].title,
    ).toBe(rootTitle + "Blog/Article/Find");
    const store = "RBAC/Subject/Me/Store/";
    expect(names("RBAC/Subject/Me/CRM/Store/Management")).toEqual([]);
    const editable = ["Create", "Edit", "Find", "Overview"];
    for (const [folder, actions] of Object.entries({
      Companies: [
        "Create",
        "Empty",
        "Error",
        "Find",
        "Loading",
        "Overview",
        "Settings",
      ],
      Offers: editable,
      Categories: ["Edit", "Find", "Overview"],
      "Attribute Keys": ["Edit", "Find", "Overview"],
      Attributes: ["Edit", "Find", "Overview"],
      Orders: ["Find", "Overview"],
      Customers: ["Find", "Overview"],
      Employees: editable,
      Tasks: editable,
      Funnels: ["Create", "Edit", "Find"],
      Accounts: [
        "Balance",
        "Find",
        "Settings",
        "Transaction",
        "Transactions",
        "Transfer",
      ],
    })) {
      expect(names(store + folder), folder).toEqual(actions);
    }
    for (const story of Object.values(checkoutPages)) {
      expect(entries[storyPrefix + story].title).toStartWith(
        rootTitle + "RBAC/Subject/Me/Checkout/",
      );
    }
    const money = "RBAC/Subject/Me/Money/";
    const firstMoneyStory = visible.find((entry) =>
      entry.title.startsWith(rootTitle + money),
    );
    expect(firstMoneyStory).toEqual(
      entries[storyPrefix + "rbac-module-subject-me-money--default"],
    );
    expect(firstMoneyStory?.title).toBe(rootTitle + money + "All Wallets");
    expect(names(money + "All Wallets")).toEqual([
      "Empty",
      "Error",
      "Find",
      "Loading",
      "Single",
    ]);
    for (const [folder, actions] of Object.entries({
      Balance: ["No bank", "Overview"],
      Transactions: ["Empty", "Find", "Missing", "Overview"],
      Exchange: ["Create"],
      Transfer: ["Create", "No bank"],
      Settings: ["Edit"],
    })) {
      expect(names(money + "Wallet/" + folder), folder).toEqual(actions);
    }
    for (const id of [
      ...[
        ...Object.values(hostPages),
        ...Object.values(profilePages),
        adminStory,
      ].map((story) => storyPrefix + story),
    ])
      expect(entries[id]?.tags, id).toContain("dev");
  },
);

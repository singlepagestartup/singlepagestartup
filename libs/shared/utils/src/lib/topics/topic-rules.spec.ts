/**
 * BDD Suite: Shared realtime topic-rule resolver.
 *
 * Given: topic rules (template-based) and the framework default rule set.
 * When: a mutation/read path is resolved to its notification topics.
 * Then: explicit rules win (with placeholder substitution + stop ordering), the
 *       canonical deriver is the fallback, and the framework defaults map the
 *       RPC/action endpoints onto the topics their readers subscribe to — the
 *       shared vocabulary for revalidation broadcasts and reader subscriptions.
 */

import {
  compileTopicRules,
  defaultCompiledTopicRules,
  resolveTopicsForPath,
  type ITopicRule,
} from "./index";

describe("resolveTopicsForPath — rules vs canonical", () => {
  /**
   * BDD Scenario: A matching rule substitutes placeholders and wins over
   * canonical derivation.
   */
  it("returns the rule topics with params substituted from the path", () => {
    const rules = compileTopicRules([
      {
        routeTemplate: "/api/x/items/[x.items.id]/publish",
        topics: ["x.items", "x.items.[x.items.id]"],
        stop: true,
      },
    ]);

    expect(resolveTopicsForPath("/api/x/items/abc-123/publish", rules)).toEqual(
      ["x.items", "x.items.abc-123"],
    );
  });

  /**
   * BDD Scenario: No rule matches → canonical deriveTopicsFromPath fallback.
   */
  it("falls back to canonical derivation when no rule matches", () => {
    const rules = compileTopicRules([
      {
        routeTemplate: "/api/x/items/[x.items.id]/publish",
        topics: ["x.items"],
      },
    ]);

    // A plain collection read no rule covers derives the canonical topic.
    expect(resolveTopicsForPath("/api/social/messages", rules)).toEqual([
      "social.messages",
    ]);
  });

  /**
   * BDD Scenario: A `stop` rule listed first overrides a later rule for the
   * same path — the mechanism a project `startup.ts` rule uses to override a
   * framework `singlepage.ts` default.
   */
  it("honors stop-ordering so an earlier rule overrides a later one", () => {
    const projectRule: ITopicRule = {
      routeTemplate: "/api/x/items",
      topics: ["x.items.project-override"],
      stop: true,
    };
    const frameworkRule: ITopicRule = {
      routeTemplate: "/api/x/items",
      topics: ["x.items"],
      stop: true,
    };

    const rules = compileTopicRules([projectRule, frameworkRule]);

    expect(resolveTopicsForPath("/api/x/items", rules)).toEqual([
      "x.items.project-override",
    ]);
  });
});

describe("defaultCompiledTopicRules — framework action endpoints", () => {
  it("refreshes a Billing receipt when a transaction or receipt association changes", () => {
    const id = "303302a0-4eb7-4cef-af04-74d7e8e72442";
    const receiptTopics = resolveTopicsForPath(
      `/api/billing/transactions/receipts/${id}`,
      defaultCompiledTopicRules,
    );
    expect(receiptTopics).toEqual(
      expect.arrayContaining([
        "billing.transactions",
        `billing.transactions.${id}`,
        "billing.transactions-to-currencies",
        "billing.transactions-to-transactions",
        "billing.transactions-to-wallets",
      ]),
    );
  });

  it.each([
    ["rbac/subjects-to-identities", "rbac.subjects-to-identities"],
    ["rbac/executions", "rbac.executions"],
  ])(
    "maps standard mutations on %s to collection and record readers",
    (route, topic) => {
      const id = "303302a0-4eb7-4cef-af04-74d7e8e72442";
      const path = `/api/${route}`;
      const readTopics = resolveTopicsForPath(path, defaultCompiledTopicRules);
      const deletedTopics = resolveTopicsForPath(
        `${path}/${id}`,
        defaultCompiledTopicRules,
      );
      expect(deletedTopics).toEqual([topic, `${topic}.${id}`]);
      expect(deletedTopics).toEqual(expect.arrayContaining(readTopics));
    },
  );

  it.each(["populate", "statement"])(
    "refreshes a wallet %s when its records or currency change",
    (operation) => {
      const id = "303302a0-4eb7-4cef-af04-74d7e8e72442";
      const topics = resolveTopicsForPath(
        `/api/billing/wallets/${operation}/${id}`,
        defaultCompiledTopicRules,
      );
      expect(topics).toEqual(
        expect.arrayContaining([
          `billing.wallets.${id}`,
          "billing.currencies",
          "billing.wallets-to-currencies",
          "billing.transactions",
          "billing.transactions-to-wallets",
          "billing.transactions-to-currencies",
          "billing.transactions-to-transactions",
        ]),
      );
      for (const route of [
        `wallets/${id}`,
        "currencies",
        "wallets-to-currencies",
        "transactions",
        "transactions-to-wallets",
        "transactions-to-currencies",
        "transactions-to-transactions",
      ]) {
        const mutationTopics = resolveTopicsForPath(
          `/api/billing/${route}`,
          defaultCompiledTopicRules,
        );
        expect(mutationTopics.some((topic) => topics.includes(topic))).toBe(
          true,
        );
      }
      if (operation === "populate") {
        expect(topics).toContain("billing.wallets");
      }
    },
  );

  it.each(["", "/303302a0-4eb7-4cef-af04-74d7e8e72442"])(
    "refreshes populated transactions at %s on any nested record change",
    (suffix) => {
      const topics = resolveTopicsForPath(
        `/api/billing/transactions/populate${suffix}`,
        defaultCompiledTopicRules,
      );
      for (const record of [
        "wallets",
        "currencies",
        "transactions",
        "transactions-to-wallets",
        "transactions-to-currencies",
        "transactions-to-transactions",
      ]) {
        expect(topics).toContain(`billing.${record}`);
      }
    },
  );

  it("refreshes the Subject transaction participants when their joined records change", () => {
    const topics = resolveTopicsForPath(
      "/api/rbac/subjects-to-billing-module-transactions/participants",
      defaultCompiledTopicRules,
    );
    for (const route of [
      "rbac/subjects-to-billing-module-transactions",
      "rbac/subjects-to-billing-module-wallets",
      "billing/transactions-to-wallets",
      "rbac/executions-to-billing-module-transactions",
      "crm/funnels-to-tasks",
      "ecommerce/stores-to-crm-module-funnels",
    ]) {
      const mutationTopics = resolveTopicsForPath(
        `/api/${route}`,
        defaultCompiledTopicRules,
      );
      expect(mutationTopics.some((topic) => topics.includes(topic))).toBe(true);
    }
  });

  it("maps generic credential changes onto the Identity collection and detail readers", () => {
    const id = "303302a0-4eb7-4cef-af04-74d7e8e72442";
    const mutation = resolveTopicsForPath(
      `/api/rbac/identities/${id}/change-password`,
      defaultCompiledTopicRules,
    );
    expect(mutation).toEqual(["rbac.identities", `rbac.identities.${id}`]);
    for (const path of [
      `/api/rbac/identities/${id}`,
      `/api/rbac/subjects/${id}/identities`,
    ]) {
      const reader = resolveTopicsForPath(path, defaultCompiledTopicRules);
      expect(reader.some((topic) => mutation.includes(topic))).toBe(true);
    }
  });
  it.each(["find-by-url", "url-segment-value", "urls"])(
    "maps Host %s reads onto Page mutation topics",
    (operation) => {
      expect(
        resolveTopicsForPath(
          `/api/host/pages/${operation}?url=%2Fprojects%2Fnew`,
          defaultCompiledTopicRules,
        ),
      ).toEqual(["host.pages"]);
    },
  );

  it("maps order totals onto every collection that changes their calculated value", () => {
    const topics = resolveTopicsForPath(
      "/api/ecommerce/orders/303302a0-4eb7-4cef-af04-74d7e8e72442/total",
      defaultCompiledTopicRules,
    );
    for (const collection of [
      "ecommerce/orders",
      "ecommerce/orders-to-products",
      "ecommerce/products",
      "ecommerce/products-to-attributes",
      "ecommerce/attribute-keys",
      "ecommerce/attribute-keys-to-attributes",
      "ecommerce/attributes",
      "ecommerce/attributes-to-billing-module-currencies",
      "billing/currencies",
    ]) {
      const mutationTopics = resolveTopicsForPath(
        `/api/${collection}/303302a0-4eb7-4cef-af04-74d7e8e72442`,
        defaultCompiledTopicRules,
      );
      expect(topics.some((topic) => mutationTopics.includes(topic))).toBe(true);
    }
    expect(topics).not.toContain("ecommerce.total");
  });

  /**
   * BDD Scenario: The ecommerce checkout RPC endpoint resolves to the orders
   * topics the cart reads subscribe to (not the literal `ecommerce.checkout`).
   */
  it("maps the checkout endpoint onto the orders topics", () => {
    const topics = resolveTopicsForPath(
      "/api/rbac/subjects/sub-1/ecommerce-module/orders/checkout",
      defaultCompiledTopicRules,
    );

    expect(topics).toContain("ecommerce.orders");
    expect(topics).not.toContain("ecommerce.checkout");
  });

  /**
   * BDD Scenario: Profile Knowledge reads resolve to the collections they join.
   * Given: the chat-sidebar and profile-scoped Knowledge document endpoints.
   * When: their realtime topics are resolved through the framework rules.
   * Then: both subscribe to Social relation and Knowledge document changes.
   */
  it("maps profile Knowledge reads onto relation and document topics", () => {
    const paths = [
      "/api/rbac/subjects/sub-1/social-module/profiles/requester-1/chats/chat-1/profiles/assistant-1/knowledge/sources",
      "/api/rbac/subjects/sub-1/social-module/profiles/assistant-1/knowledge/sources",
    ];

    for (const path of paths) {
      expect(resolveTopicsForPath(path, defaultCompiledTopicRules)).toEqual([
        "social.profiles-to-knowledge-module-sources",
        "knowledge.sources",
        "knowledge.chunks",
        "knowledge.sources-to-chunks",
        "knowledge.sources-to-file-storage-module-files",
      ]);
    }
  });

  it.each(["", "/source-id"])(
    "refreshes the personal profile list for a source change at %s",
    (suffix) => {
      expect(
        resolveTopicsForPath(
          `/api/rbac/subjects/owner/social-module/profiles/mine/knowledge/sources/personal${suffix}`,
          defaultCompiledTopicRules,
        ),
      ).toEqual([
        "social.profiles-to-knowledge-module-sources",
        "knowledge.sources",
      ]);
    },
  );

  it("invalidates attachment and index readers from scoped Source attachment changes", () => {
    const path =
      "/api/rbac/subjects/sub-1/social-module/profiles/requester-1/chats/chat-1/profiles/assistant-1/knowledge/sources/source-1/files";
    const topics = resolveTopicsForPath(path, defaultCompiledTopicRules);
    for (const read of [
      "/api/knowledge/chunks",
      "/api/knowledge/sources-to-chunks",
      "/api/knowledge/sources-to-file-storage-module-files",
    ])
      expect(
        topics.some((topic) =>
          resolveTopicsForPath(read, defaultCompiledTopicRules).includes(topic),
        ),
      ).toBe(true);
    expect(topics).toEqual(
      expect.arrayContaining([
        "knowledge.sources-to-file-storage-module-files",
        "knowledge.chunks",
        "knowledge.sources-to-chunks",
      ]),
    );
  });
});

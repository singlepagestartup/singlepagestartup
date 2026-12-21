/**
 * BDD Suite: Website Builder public Markdown coverage
 * Given the UI and SDK registries for public Website Builder models
 * When a persisted or display variant changes
 * Then it has an explicit Markdown projection or a documented exclusion
 */
import { content as button } from "@sps/website-builder/models/button/frontend/markdown";
import { variants as buttonVariants } from "@sps/website-builder/models/button/sdk/model";
import { content as buttonsArray } from "@sps/website-builder/models/buttons-array/frontend/markdown";
import { variants as buttonsArrayVariants } from "@sps/website-builder/models/buttons-array/sdk/model";
import { content as feature } from "@sps/website-builder/models/feature/frontend/markdown";
import { variants as featureVariants } from "@sps/website-builder/models/feature/sdk/model";
import { content as widget } from "@sps/website-builder/models/widget/frontend/markdown";
import {
  protectedTextWidgetVariant,
  variants as widgetVariants,
} from "@sps/website-builder/models/widget/sdk/model";
import type {
  IContentModel,
  IMarkdownModelOverride,
} from "@sps/shared-frontend-api";

import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
} from "@sps/shared-frontend-api/markdown";

interface IModelCoverage {
  model: string;
  sdkVariants: readonly string[];
  markdown: IContentModel;
  exclusions: readonly string[];
}

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });

function componentVariants(model: string) {
  const { variants } = jest.requireActual(
    `@sps/website-builder/models/${model}/frontend/component/src/lib/variants`,
  );
  return Object.keys(variants);
}

function disabledVariants(model: string) {
  const { content } = jest.requireActual<{ content: IMarkdownModelOverride }>(
    `@sps/website-builder/models/${model}/frontend/markdown/src/lib/startup/variants`,
  );
  return Object.entries(content.variants ?? {}).flatMap(([name, value]) =>
    value === false ? [name] : [],
  );
}

function isDisplayVariant(name: string) {
  return name !== "hidden" && name !== "find" && !name.startsWith("admin-");
}

const coverage: IModelCoverage[] = [
  {
    model: "button",
    sdkVariants: buttonVariants,
    markdown: button,
    // The label comes from JSX supplied by the caller.
    exclusions: ["children"],
  },
  {
    model: "buttons-array",
    sdkVariants: buttonsArrayVariants,
    markdown: buttonsArray,
    exclusions: [],
  },
  {
    model: "feature",
    sdkVariants: featureVariants,
    markdown: feature,
    exclusions: [],
  },
  {
    model: "widget",
    sdkVariants: widgetVariants,
    markdown: widget,
    // The protected variants require authorized data. The remaining saved
    // AI Chat variants have renderers but no public Markdown policy.
    exclusions: [
      protectedTextWidgetVariant,
      "content-social-chat-default",
      "content-wallet-accounts",
      "content-ai-chat-help",
      "content-ai-chat-profile-create",
      "landing-ai-chat",
      "navbar-ai-chat",
    ],
  },
];

/** BDD Scenario: Display and saved variants have an explicit publication policy. */
it.each(coverage)(
  "accounts for every $model display or saved variant",
  ({ model, sdkVariants, markdown, exclusions }) => {
    const names = new Set([...sdkVariants, ...componentVariants(model)]);
    const excluded = new Set([...exclusions, ...disabledVariants(model)]);
    for (const name of names) {
      if (!isDisplayVariant(name)) {
        continue;
      }
      expect({
        name,
        published: Object.hasOwn(markdown.variants, name),
      }).toEqual({
        name,
        published: !excluded.has(name),
      });
    }
    expect(markdown.variants).not.toHaveProperty("hidden");
  },
);

it("publishes the follow-up text and localizes the footer link", async () => {
  const policy = createContentPolicy({
    "website-builder": { models: { feature, button }, relations: {} },
  });
  const document = new ContentDocument(policy, defaultContentLimits, "/", "en");
  const followup = await document.blocks("website-builder/models/feature", {
    id: "10000000-0000-4000-8000-000000000001",
    variant: "landing-followup",
    title: { en: "Next steps" },
    description: { en: "Choose a service." },
    subtitle: { en: "Internal note" },
  });
  expect(followup).toEqual({
    blocks: [
      { type: "heading", level: 2, text: "Next steps" },
      { type: "paragraph", text: "Choose a service." },
    ],
  });
  const footer = await document.blocks("website-builder/models/button", {
    id: "10000000-0000-4000-8000-000000000002",
    variant: "footer-link",
    title: { en: "Services" },
    description: { en: "Unused caption" },
    url: "/services",
  });
  expect(footer).toEqual({
    blocks: [{ type: "link", text: "Services", href: "/en/services" }],
  });
});

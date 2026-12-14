/**
 * BDD Suite: Website Builder public Markdown coverage
 * Given the UI and SDK registries for public Website Builder models
 * When a persisted or display variant changes
 * Then it has an explicit Markdown projection or a documented exclusion
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { content as button } from "@sps/website-builder/models/button/frontend/markdown/src/lib/singlepage/variants";
import { variants as buttonVariants } from "@sps/website-builder/models/button/sdk/model";
import { content as buttonsArray } from "@sps/website-builder/models/buttons-array/frontend/markdown/src/lib/singlepage/variants";
import { variants as buttonsArrayVariants } from "@sps/website-builder/models/buttons-array/sdk/model";
import { content as feature } from "@sps/website-builder/models/feature/frontend/markdown/src/lib/singlepage/variants";
import { variants as featureVariants } from "@sps/website-builder/models/feature/sdk/model";
import { content as widget } from "./variants";
import {
  protectedTextWidgetVariant,
  variants as widgetVariants,
} from "@sps/website-builder/models/widget/sdk/model";
import type {
  IContentModel,
  IMarkdownModelOverride,
} from "@sps/shared-frontend-api";

interface IModelCoverage {
  model: string;
  sdkVariants: readonly string[];
  markdown: IContentModel;
  exclusions: readonly string[];
}

const modelsDirectory = resolve(__dirname, "../../../../../..");

function componentVariants(model: string, layer: "singlepage" | "startup") {
  const file = resolve(
    modelsDirectory,
    model,
    "frontend/component/src/lib",
    layer,
    "variants.ts",
  );
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
  );
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) {
      continue;
    }

    for (const { name, initializer } of statement.declarationList
      .declarations) {
      if (!ts.isIdentifier(name) || name.text !== "variants") {
        continue;
      }

      if (!initializer || !ts.isObjectLiteralExpression(initializer)) {
        throw new Error(`Expected an explicit variants registry in ${file}`);
      }

      return initializer.properties.map(({ name: key }) => {
        if (key && (ts.isIdentifier(key) || ts.isStringLiteral(key))) {
          return key.text;
        }
        throw new Error(`Expected a named variant in ${file}`);
      });
    }
  }
  throw new Error(`No variants registry found in ${file}`);
}

function startupMarkdownVariants(model: string) {
  const file = resolve(
    modelsDirectory,
    model,
    "frontend/markdown/src/lib/startup/variants.ts",
  );
  const { content } = jest.requireActual<{ content: IMarkdownModelOverride }>(
    file,
  );
  return content.variants ?? {};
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
    // These variants require authorized data.
    exclusions: [
      protectedTextWidgetVariant,
      "content-social-chat-default",
      "content-wallet-accounts",
    ],
  },
];

/** BDD Scenario: Display and saved variants have an explicit publication policy. */
it.each(coverage)(
  "accounts for every $model display or saved variant",
  ({ model, sdkVariants, markdown, exclusions }) => {
    const baseViews = componentVariants(model, "singlepage").filter(
      isDisplayVariant,
    );
    const uncoveredBase = baseViews.filter(
      (name) => !Object.hasOwn(markdown.variants, name),
    );
    expect(uncoveredBase.sort()).toEqual([...exclusions].sort());

    const startup = startupMarkdownVariants(model);
    const additionalVariants = new Set([
      ...sdkVariants,
      ...componentVariants(model, "startup"),
    ]);
    const uncoveredAdditional = [...additionalVariants]
      .filter(isDisplayVariant)
      .filter((name) => !baseViews.includes(name))
      .filter((name) => !Object.hasOwn(markdown.variants, name))
      .filter((name) => !Object.hasOwn(startup, name));
    expect(uncoveredAdditional).toEqual([]);
    expect(markdown.variants).not.toHaveProperty("hidden");
  },
);

/** BDD Scenario: The follow-up section publishes the heading and description. */
it("projects only the visible follow-up fields", () => {
  expect(feature.variants["landing-followup"]?.fields).toEqual({
    title: 2,
    paragraphs: ["description"],
  });
  expect(button.variants["footer-link"]).toBe(button.variants.default);
});

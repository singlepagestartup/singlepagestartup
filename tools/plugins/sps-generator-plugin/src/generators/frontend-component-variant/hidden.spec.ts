/**
 * BDD Suite: hidden model and relation variants.
 * Given an entity without a loaded record
 * When a page selects its hidden variant
 * Then the public component renders no markup.
 */
import { globSync } from "node:fs";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { IComponentProps as IWalletProps } from "@sps/billing/models/wallet/frontend/component";
import type { IComponentProps as ISubjectsToFilesProps } from "@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });

const hidden = {
  variant: "hidden",
  language: "en",
} as const satisfies IWalletProps & ISubjectsToFilesProps;
const components = globSync(
  "libs/modules/*/{models,relations}/*/frontend/component",
);

it.each(components)("renders %s without loading a record", (path) => {
  const { Component } = jest.requireActual<{
    Component: ComponentType<typeof hidden>;
  }>(path.replace("libs/modules/", "@sps/"));
  expect(renderToStaticMarkup(createElement(Component, hidden))).toBe("");
});

it.each(components)(
  "renders %s without markup when the saved variant is no longer registered",
  (path) => {
    const { Component } = jest.requireActual<{
      Component: ComponentType<{ variant: string; language: string }>;
    }>(path.replace("libs/modules/", "@sps/"));
    expect(
      renderToStaticMarkup(
        createElement(Component, {
          variant: "removed-project-variant",
          language: "en",
        }),
      ),
    ).toBe("");
  },
);

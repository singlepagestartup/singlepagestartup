/**
 * BDD Suite: Feature file placement.
 * Given: a Feature reader that has loaded its file link.
 * When: the client or server renders the Feature.
 * Then: the file placement reuses that link without another read.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { Component } from "./Component";
import type { IModel } from "./interface";

jest.mock("@sps/shared-ui-shadcn", () => ({ TipTap: () => null }));
jest.mock("@sps/shared-frontend-client-utils", () => ({ cn: () => "" }));
jest.mock(
  "@sps/website-builder/relations/features-to-file-storage-module-files/frontend/component",
  () => ({
    Component: ({ variant, children, data, dataSource }: any) =>
      variant === "find" ? (
        children({ data: [{ id: "file-link", variant: "default" }] })
      ) : (
        <i data-link={data.id} data-source={dataSource} />
      ),
  }),
);

it.each([true, false])(
  "reuses the feature file link returned by the reader (isServer=%s)",
  (isServer) => {
    const markup = renderToStaticMarkup(
      <Component
        data={{ id: "feature" } as IModel}
        language="en"
        variant="default"
        isServer={isServer}
      />,
    );
    expect(markup).toContain('data-link="file-link" data-source="props"');
  },
);

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Component } from "./Component";
import { variant, type IComponentProps } from "./interface";

const mockEntries = [
  { product: { id: "product", slug: "brief/plan" }, offer: { id: "offer" } },
];
jest.mock("../ServiceOffers", () => ({
  ServiceOffers: (props: {
    children: (entries: typeof mockEntries) => ReactNode;
  }) => props.children(mockEntries),
}));
jest.mock("../ServiceFrame", () => ({
  ServiceFrame: (props: { children: ReactNode }) => props.children,
}));
jest.mock("../service-price", () => ({ ServicePrice: () => null }));
jest.mock("@sps/website-builder/models/widget/frontend/component", () => ({
  ServiceCard: (props: { href: string }) => <a href={props.href}>Service</a>,
}));

it.each([
  ["/framework/services/", "/ru/framework/services/brief%2Fplan"],
  [undefined, "/ru/ecommerce/products/brief%2Fplan"],
])(
  "builds the detail link from the product list path %s",
  (path, expectedHref) => {
    const html = renderToStaticMarkup(
      <Component
        isServer
        variant={variant}
        language="ru"
        data={{ id: "widget" } as IComponentProps["data"]}
        ecommerceModuleProductListPath={path}
      />,
    );
    expect(html).toContain('data-id="offer"');
    expect(html).toContain('data-id="product"');
    expect(html).toContain(`href="${expectedHref}"`);
  },
);

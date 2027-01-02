import {
  defineMarkdownRelation,
  type IContentReadContext,
} from "@sps/shared-frontend-api";
import { api as ecommerceModuleProductApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as ecommerceModuleWidgetApi } from "@sps/ecommerce/models/widget/sdk/server";
import { api as ecommerceModuleWidgetsToProductsApi } from "@sps/ecommerce/relations/widgets-to-products/sdk/server";
import { content as ecommerceModuleWidgetsToProductsContent } from "@sps/ecommerce/relations/widgets-to-products/frontend/markdown";
import { api as widgetsToEcommerceModuleWidgetsApi } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/sdk/server";
import { content as widgetsToEcommerceModuleWidgetsContent } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/markdown";
import { walletTopups } from "./wallet-topups";

afterEach(() => {
  jest.restoreAllMocks();
});

it("publishes only one-off products linked by the wallet top-up widget", async () => {
  const context = {
    pathname: "/ecommerce",
    language: "en",
    routeRecord: () => undefined,
    find: async (read) => {
      if (read === widgetsToEcommerceModuleWidgetsApi.find) {
        return [
          {
            id: "owner",
            variant: "default",
            widgetId: "wallet",
            ecommerceModuleWidgetId: "catalogue",
          },
        ];
      }
      if (read === ecommerceModuleWidgetApi.find) {
        return [{ id: "catalogue", variant: "product-list-default" }];
      }
      if (read === ecommerceModuleWidgetsToProductsApi.find) {
        return ["one-off", "subscription"].map((id) => ({
          id,
          variant: "default",
          widgetId: "catalogue",
          productId: id,
        }));
      }
      if (read === ecommerceModuleProductApi.find) {
        return [
          { id: "one-off", variant: "default", type: "one_off" },
          { id: "subscription", variant: "default", type: "subscription" },
        ];
      }
      throw new Error("Unexpected content SDK");
    },
    read: jest.fn(),
  } satisfies IContentReadContext;

  await expect(
    walletTopups(context, {
      id: "wallet",
      variant: "subject-me-ecommerce-module-deposit-find",
    }),
  ).resolves.toEqual([
    {
      source: "ecommerce/models/product",
      id: "one-off",
      view: "card",
      project: expect.any(Function),
    },
  ]);
});

it.each([
  {
    name: "wallet's catalogue association",
    relation: widgetsToEcommerceModuleWidgetsContent,
  },
  {
    name: "catalogue's product association",
    relation: ecommerceModuleWidgetsToProductsContent,
  },
])(
  "skips every lookup when Startup disables the $name",
  async ({ relation }) => {
    const effective = defineMarkdownRelation(relation, {
      variants: { default: false },
    });
    jest.replaceProperty(relation, "variants", effective.variants);
    const find = jest.fn(async () => []);
    const context = {
      pathname: "/ecommerce",
      language: "en",
      routeRecord: () => undefined,
      find,
      read: jest.fn(),
    } satisfies IContentReadContext;

    await expect(
      walletTopups(context, {
        id: "wallet",
        variant: "subject-me-ecommerce-module-deposit-find",
      }),
    ).resolves.toEqual([]);
    expect(find).not.toHaveBeenCalled();
  },
);

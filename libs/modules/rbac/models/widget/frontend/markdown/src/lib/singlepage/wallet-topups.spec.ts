import {
  defineMarkdownRelation,
  type IContentReadContext,
} from "@sps/shared-frontend-api";
import { api as productApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as ecommerceWidgetApi } from "@sps/ecommerce/models/widget/sdk/server";
import { api as productLinksApi } from "@sps/ecommerce/relations/widgets-to-products/sdk/server";
import { content as productLinks } from "@sps/ecommerce/relations/widgets-to-products/frontend/markdown";
import { api as ecommerceWidgetLinksApi } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/sdk/server";
import { content as ecommerceWidgetLinks } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/markdown";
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
      if (read === ecommerceWidgetLinksApi.find) {
        return [
          {
            id: "owner",
            variant: "default",
            widgetId: "wallet",
            ecommerceModuleWidgetId: "catalogue",
          },
        ];
      }
      if (read === ecommerceWidgetApi.find) {
        return [{ id: "catalogue", variant: "product-list-default" }];
      }
      if (read === productLinksApi.find) {
        return ["one-off", "subscription"].map((id) => ({
          id,
          variant: "default",
          widgetId: "catalogue",
          productId: id,
        }));
      }
      if (read === productApi.find) {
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
      variant: "subject-me-ecommerce-module-token-find",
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
  { name: "wallet's catalogue association", relation: ecommerceWidgetLinks },
  { name: "catalogue's product association", relation: productLinks },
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
        variant: "subject-me-ecommerce-module-token-find",
      }),
    ).resolves.toEqual([]);
    expect(find).not.toHaveBeenCalled();
  },
);

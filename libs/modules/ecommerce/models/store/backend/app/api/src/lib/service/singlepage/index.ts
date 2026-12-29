import { createService as createStoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import {
  primaryStoreParams,
  selectPrimaryStore,
} from "@sps/ecommerce/models/store/sdk/model";
import { selectStoreOfferForProduct } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import "reflect-metadata";

import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/store/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action !== "delete") return;
    // The association retains the funnel even before the first task exists.
    if (await createStoreFunnels(this.appAssembly).retainsStore(record.id))
      throw new Error(
        "Conflict error. A store with a retained funnel cannot be deleted",
      );
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  async storefront(ref?: string, by: "id" | "slug" = "id") {
    if (ref === undefined) {
      const candidates = await this.find({ params: primaryStoreParams });
      const store = selectPrimaryStore(candidates);
      if (store) {
        return store;
      }
      if (candidates.length) {
        throw new Error("Configuration error. Select a primary store");
      }
    } else {
      const [store] = await this.find({
        params: {
          filters: {
            and: [
              { column: by, method: "eq", value: ref },
              { column: "variant", method: "ne", value: "hidden" },
            ],
          },
          limit: 1,
        },
      });
      if (store) {
        return store;
      }
    }
    throw new Error("Not Found error. Storefront unavailable");
  }

  async products(storeId: string) {
    const store = await this.storefront(storeId);
    const entries = await this.retailProducts(store.id);
    return {
      storeId: store.id,
      products: entries.map(({ product, offer }) => ({
        productId: product.id,
        offerId: offer.id,
        slug: product.slug,
        kind: product.kind,
        title: product.title ?? { en: product.adminTitle },
        description: product.shortDescription ?? undefined,
      })),
    };
  }

  async retailProducts(storeId: string, productId?: string, offerId?: string) {
    const offers = await this.module.storesToProducts.find({
      params: {
        filters: {
          and: [
            { column: "storeId", method: "eq", value: storeId },
            { column: "variant", method: "eq", value: "default" },
            ...(productId
              ? [
                  {
                    column: "productId",
                    method: "eq" as const,
                    value: productId,
                  },
                ]
              : []),
          ],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    const offersByProduct = new Map<string, typeof offers>();
    for (const offer of offers) {
      const group = offersByProduct.get(offer.productId);
      if (group) group.push(offer);
      else offersByProduct.set(offer.productId, [offer]);
    }
    const ids = [...offersByProduct.keys()];
    if (!ids.length) return [];
    const products = await this.module.product.find({
      params: {
        filters: {
          and: [
            { column: "id", method: "inArray", value: ids },
            { column: "variant", method: "eq", value: "default" },
          ],
        },
      },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    return ids.flatMap((id) => {
      const product = byId.get(id);
      if (!product) return [];
      const offer = selectStoreOfferForProduct({
        offers: offersByProduct.get(id) ?? [],
        product,
        storeId,
        offerId,
      });
      return offer ? [{ product, offer }] : [];
    });
  }
}

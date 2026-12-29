import { and, asc, eq } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { createService as createFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { createService as createProduct } from "@sps/ecommerce/models/product/backend/app/api/src/lib/bootstrap";
import { createService as createOffer } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/bootstrap";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-crm-module-funnels/backend/repository/database";
import type { TFunnelKind } from "@sps/crm/models/funnel/sdk/model";
import type { IProductScope, Repository } from "../../repository";

interface ISelection {
  storeId: string;
  productId?: string;
  offerId?: string;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  records() {
    return new CRUDService<typeof Table.$inferSelect>(
      this.repository,
    ).withAppAssembly(this.appAssembly);
  }

  private get rows() {
    return this.repository as Repository;
  }

  private async offers(scope: IProductScope) {
    const source = createOffer(this.appAssembly).readProjection("store_offers");
    await source.track({
      and: [
        { column: "storeId", method: "eq", value: scope.storeId },
        { column: "productId", method: "eq", value: scope.productId },
      ],
    });
    return this.readQueries
      .select({ id: source.records.id, settings: source.records.settings })
      .from(source.records)
      .where(
        and(
          eq(source.records.storeId, scope.storeId),
          eq(source.records.productId, scope.productId),
        ),
      )
      .orderBy(asc(source.records.id));
  }

  async resolveSelection(input: ISelection) {
    if (input.offerId) {
      const offer = await createOffer(this.appAssembly).findById({
        id: input.offerId,
      });
      if (
        !offer ||
        offer.storeId !== input.storeId ||
        (input.productId && input.productId !== offer.productId)
      ) {
        throw new Error(
          "Not Found error. Offer does not match the store and product",
        );
      }
      return { offerId: offer.id, productId: offer.productId };
    }
    if (!input.productId) return { offerId: undefined, productId: undefined };
    const offers = await this.offers({
      storeId: input.storeId,
      productId: input.productId,
    });
    if (offers.length !== 1)
      throw new Error(
        offers.length
          ? "Conflict error. Select an offer for this product"
          : "Not Found error. Product is unavailable in this store",
      );
    return { offerId: offers[0].id, productId: input.productId };
  }

  async forProduct(scope: IProductScope) {
    const offers = await this.offers(scope);
    const open = offers.filter((offer) => !offer.settings.closedForNewOrders);
    const links = await this.rows.links(open.map(({ id }) => id));
    const ids = [...new Set(links.map(({ funnelId }) => funnelId))];
    if (ids.length > 1)
      throw new Error(
        "Conflict error. The store product has conflicting funnel assignments",
      );
    return ids[0] ?? null;
  }

  async assign(
    scope: IProductScope & {
      funnelId: string;
      expectedFunnelId?: string | null;
    },
  ) {
    return this.rows.withProduct(scope, async () => {
      const funnel = await createFunnel(this.appAssembly).current(
        scope.storeId,
        scope.funnelId,
      );
      if (
        funnel.kind !== "individual-service" ||
        funnel.definition.maintenanceSourceId
      ) {
        throw new Error(
          "Validation error. Select a service funnel belonging to this store",
        );
      }
      const product = await createProduct(this.appAssembly).findById({
        id: scope.productId,
      });
      if (product?.kind !== "service" || product.type !== "one_off") {
        throw new Error("Validation error. Choose a one-off service product");
      }
      const offers = (await this.offers(scope)).filter(
        ({ settings }) => !settings.closedForNewOrders,
      );
      if (!offers.length)
        throw new Error("Not Found error. The store product has no open offer");
      const offerIds = offers.map(({ id }) => id);
      const links = await this.rows.links(offerIds);
      const ids = new Set(links.map(({ funnelId }) => funnelId));
      if (
        scope.expectedFunnelId !== undefined &&
        [...ids].some(
          (id) => id !== scope.expectedFunnelId && id !== scope.funnelId,
        )
      )
        throw new Error("Conflict error. The product funnel has changed");
      if (scope.expectedFunnelId && !ids.size)
        throw new Error("Conflict error. The product funnel was removed");
      if (
        links.length !== offers.length ||
        ids.size !== 1 ||
        !ids.has(scope.funnelId)
      ) {
        await this.rows.assign(offerIds, links, scope.funnelId);
      }
      return funnel;
    });
  }

  async resolve(input: ISelection & { kind: TFunnelKind; formId?: string }) {
    const funnels = createFunnel(this.appAssembly);
    if (input.kind !== "individual-service") return funnels.resolve(input);
    let productId = input.productId;
    if (input.offerId)
      productId = (await this.resolveSelection(input)).productId;
    if (!productId) return null;
    const id = await this.forProduct({ storeId: input.storeId, productId });
    if (!id) return null;
    const funnel = await funnels.current(input.storeId, id);
    if (funnel.kind !== input.kind)
      throw new Error(
        "Conflict error. The product has an invalid service funnel",
      );
    return funnel;
  }

  override async create(): Promise<never> {
    throw new Error("Forbidden error. Use assign to select a product funnel");
  }
  override async findOrCreate(): Promise<never> {
    throw new Error("Forbidden error. Use assign to select a product funnel");
  }
  override async update(): Promise<never> {
    throw new Error("Forbidden error. Use assign to change a product funnel");
  }
  protected override async beforeLifecycleChange(): Promise<never> {
    throw new Error(
      "Forbidden error. Product funnel assignments are managed by the store",
    );
  }
}

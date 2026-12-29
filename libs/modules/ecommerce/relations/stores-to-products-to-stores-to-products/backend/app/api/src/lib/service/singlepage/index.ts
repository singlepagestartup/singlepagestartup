import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI, type ISeedResult } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/backend/repository/database";
import { Repository } from "../../repository";
import { asc, eq, inArray } from "drizzle-orm";

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  constructor(@inject(DI.IRepository) readonly repository: Repository) {
    super(repository);
  }

  protected async readers() {
    const { createServices } =
      await import("@sps/ecommerce/backend/app/api/src/lib/services");
    const services = this.appAssembly.getOrCreate(createServices);
    return { offers: services.storesToProducts, products: services.product };
  }

  async lockOfferProducts(offerIds: string[]) {
    const { offers, products } = await this.readers();
    const offer = offers.readProjection("locked_offers");
    const product = products.offerLockProjection("locked_products");
    const Offer = offer.records;
    const Product = product.records;
    await offer.track({
      and: [{ column: "id", method: "inArray", value: offerIds }],
    });
    await product.track();
    // Lock both offers and their Products before the service reads validation data.
    await this.readQueries
      .select({ id: Offer.id })
      .from(Offer)
      .innerJoin(Product, eq(Product.id, Offer.productId))
      .where(inArray(Offer.id, offerIds))
      .orderBy(asc(Offer.id))
      .for("share");
  }

  private async assertLink(data: typeof Table.$inferInsert, importing = false) {
    await this.repository.lockTargetService(data.targetStoresToProductsId);
    await this.lockOfferProducts([
      data.sourceStoresToProductsId,
      data.targetStoresToProductsId,
    ]);
    const { offers: offerReader, products: productReader } =
      await this.readers();
    const offers = await offerReader.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: [
                data.sourceStoresToProductsId,
                data.targetStoresToProductsId,
              ],
            },
          ],
        },
      },
    });
    const source = offers.find(
      (offer) => offer.id === data.sourceStoresToProductsId,
    );
    const target = offers.find(
      (offer) => offer.id === data.targetStoresToProductsId,
    );
    // JSON also contains links with hidden offers. The seed has already
    // resolved both endpoints and these links are not active definitions.
    if (importing && (!source || !target)) return;
    const products = await productReader.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: offers.map((offer) => offer.productId),
            },
          ],
        },
      },
    });
    const productById = new Map(
      products.map((product) => [product.id, product]),
    );
    if (
      !source ||
      !target ||
      !productById.has(source.productId) ||
      source.id === target.id ||
      (source.variant !== "default" &&
        (source.variant !== "hidden" || data.variant === "fulfilled-by")) ||
      productById.get(target.productId)?.kind !== "service"
    ) {
      throw new Error("Validation error. Invalid source offer or service");
    }
    if (data.variant === "fulfilled-by") {
      if (
        target.variant !== "provider" ||
        source.productId !== target.productId
      ) {
        throw new Error(
          "Validation error. Provider must fulfill the same service product",
        );
      }
    } else if (target.variant !== "default") {
      throw new Error(
        "Validation error. Delivery and add-ons must be active service offers",
      );
    }
    if (data.variant !== "fulfilled-by") {
      const siblings = await offerReader.find({
        params: {
          filters: {
            and: [
              { column: "productId", method: "eq", value: source.productId },
            ],
          },
        },
      });
      const existing = await this.find({
        params: {
          filters: {
            and: [
              {
                column: "sourceStoresToProductsId",
                method: "inArray",
                value: siblings.map((offer) => offer.id),
              },
              {
                column: "targetStoresToProductsId",
                method: "eq",
                value: target.id,
              },
            ],
          },
        },
      });
      if (
        existing.some(
          (link) =>
            link.id !== data.id &&
            (link.variant !== (data.variant ?? Table.variant.default) ||
              link.recurrence !==
                (data.recurrence ?? Table.recurrence.default)),
        )
      ) {
        throw new Error(
          "Validation error. Service role and recurrence must agree across offers for the same product",
        );
      }
    }
  }

  protected override async insert(data: typeof Table.$inferInsert) {
    return this.repository.withWriteLock(async () => {
      await this.assertLink(data);
      return super.insert(data);
    });
  }

  override async update(props: {
    id: string;
    data: typeof Table.$inferSelect;
  }) {
    return this.updateLink(props.id, props.data, () => super.update(props));
  }

  private async updateLink(
    id: string,
    data: Partial<typeof Table.$inferInsert>,
    write: () => Promise<typeof Table.$inferSelect | null>,
  ) {
    return this.repository.withWriteLock(async () => {
      const previous = await this.repository.lockById(id);
      if (!previous) {
        return null;
      }
      await this.assertLink({ ...previous, ...data });
      return write();
    });
  }

  override async seed(props?: { seeds: ISeedResult[] }) {
    return this.repository.withWriteLock(() =>
      this.repository.seed(props, (row) => this.assertLink(row, true)),
    );
  }
}

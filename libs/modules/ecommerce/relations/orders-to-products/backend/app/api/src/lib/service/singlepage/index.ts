import { createService as createLineOffers } from "@sps/ecommerce/relations/orders-to-products-to-stores-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createLineHierarchy } from "@sps/ecommerce/relations/orders-to-products-to-orders-to-products/backend/app/api/src/lib/bootstrap";
import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import type { IOrderLineTotals } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import type { Service as OfferService } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service";
import type { IQuoteOptions } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage";
import type { IOfferQuoteInput } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  RelationTarget,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import {
  Table,
  type IOrderLineSelection,
} from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Repository } from "../../repository";
import { Service as AttributeKeyService } from "@sps/ecommerce/models/attribute-key/backend/app/api/src/lib/service";
import { Service as GetTotalService } from "../startup/get-total";
import type { IExecuteProps as IGetTotalExecuteProps } from "./get-total";
import { OrdersToProductsDI } from "../../di";

type Line = typeof Table.$inferSelect & IOrderLineSelection;

@injectable()
export class Service extends CRUDService<Line> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  constructor(
    @inject(DI.IRepository) readonly repository: Repository,
    @inject(OrdersToProductsDI.IAttributeKeysService)
    private readonly attributeKey: AttributeKeyService,
    @inject(OrdersToProductsDI.IOffersService) readonly offers: OfferService,
  ) {
    super(repository);
  }

  private get selectedOffer() {
    return new RelationTarget(
      createLineOffers(this.appAssembly),
      "orderLineId",
      "offerId",
      "selected",
    );
  }

  private get parentLine() {
    return new RelationTarget(
      createLineHierarchy(this.appAssembly),
      "childLineId",
      "parentLineId",
      "child",
    );
  }

  private async withSelections(
    rows: (typeof Table.$inferSelect)[],
  ): Promise<Line[]> {
    if (!rows.length) {
      return [];
    }
    const ids = rows.map((row) => row.id);
    const [offers, parents] = await Promise.all([
      this.selectedOffer.targets(ids),
      this.parentLine.targets(ids),
    ]);
    return rows.map((row) => ({
      ...row,
      offerId: offers.get(row.id) ?? null,
      parentLineId: parents.get(row.id) ?? null,
    }));
  }

  override async find(props?: FindServiceProps) {
    return this.withSelections(await super.find(props));
  }

  override async findById(props: { id: string }) {
    const row = await super.findById(props);
    return row ? (await this.withSelections([row]))[0] : null;
  }

  protected override async insert(
    data: typeof Table.$inferInsert & Partial<IOrderLineSelection>,
  ) {
    const { offerId, parentLineId, ...line } = data;
    return this.repository.inTransaction(async () => {
      const row = await super.insert(line);
      if (offerId) {
        await this.selectedOffer.set(row.id, offerId);
      }
      if (parentLineId) {
        await this.parentLine.set(row.id, parentLineId);
      }
      return {
        ...row,
        offerId: offerId ?? null,
        parentLineId: parentLineId ?? null,
      };
    });
  }

  override async update(props: { id: string; data: Partial<Line> }) {
    const { offerId, parentLineId, ...fields } = props.data;
    return this.repository.inTransaction(async () => {
      await this.repository.lockLine(props.id);
      const row = Object.keys(fields).length
        ? await super.update({ id: props.id, data: fields })
        : await super.findById(props);
      if (!row) {
        return null;
      }
      if (offerId !== undefined) {
        await this.selectedOffer.set(row.id, offerId);
      }
      if (parentLineId !== undefined) {
        await this.parentLine.set(row.id, parentLineId);
      }
      return (await this.withSelections([row]))[0];
    });
  }

  override async delete(props: { id: string }) {
    return this.repository.inTransaction(async () => {
      await this.repository.lockLine(props.id);
      const row = await this.findById(props);
      if (!row) {
        return super.delete(props);
      }
      // A cart removes its attached service lines with the main purchase.
      const pending = [row.id];
      const removed = new Set(pending);
      while (pending.length) {
        const children = await this.parentLine.sources(pending.splice(0));
        const parentLinks = children.length
          ? await createLineHierarchy(this.appAssembly).find({
              params: {
                filters: {
                  and: [
                    {
                      column: "childLineId",
                      method: "inArray",
                      value: children,
                    },
                    { column: "variant", method: "eq", value: "child" },
                  ],
                },
              },
            })
          : [];
        const retainedChildren = new Set(
          parentLinks
            .filter((link) => !removed.has(link.parentLineId))
            .map((link) => link.childLineId),
        );
        for (const id of children) {
          if (removed.has(id) || retainedChildren.has(id)) {
            continue;
          }
          await this.repository.lockLine(id);
          const child = await super.findById({ id });
          if (child?.orderId === row.orderId) {
            pending.push(id);
            removed.add(id);
          }
        }
      }
      for (const id of removed) {
        await super.delete({ id });
      }
      return row;
    });
  }

  offerSelection(lines: Line[], currencyId: string): IOfferQuoteInput {
    const mains = lines.filter((line) => !line.parentLineId);
    const main = mains[0];
    if (
      mains.length !== 1 ||
      !main?.offerId ||
      lines.some(
        (line) =>
          !line.offerId || (line.parentLineId && line.parentLineId !== main.id),
      )
    ) {
      throw new Error(
        "Conflict error. Choose a retail offer for each cart position",
      );
    }
    return {
      lineId: main.id,
      offerId: main.offerId,
      currencyId,
      quantity: main.quantity,
      destination: main.destination,
      services: lines
        .filter((line) => line.parentLineId === main.id)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((line) => ({
          lineId: line.id,
          offerId: line.offerId!,
          quantity: line.quantity,
        })),
    };
  }

  async offerTotals(
    lines: Line[],
    lineId?: string,
    options: IQuoteOptions = {},
  ) {
    const input = this.offerSelection(lines, "");
    const quotes = await this.offers.quoteCurrencies(input, options);
    const totals: IOrderLineTotals["totals"] = [];
    for (const { quote, currency } of quotes) {
      if (quote.amount === null) {
        continue;
      }
      const amount = lineId
        ? quote.charges.find((charge) => charge.lineId === lineId)?.amount
        : quote.amount;
      if (amount !== undefined) {
        totals.push({ total: Number(amount), billingModuleCurrency: currency });
      }
    }
    const unpriced: IOrderLineTotals["unpriced"] = [];
    if (!totals.length) {
      const primary = lines.find(
        (line) => line.id === (lineId ?? input.lineId),
      )!;
      unpriced.push({
        ordersToProductsId: primary.id,
        productId: primary.productId,
        reason:
          quotes[0]?.quote.issues[0]?.message ?? "No available offer price",
      });
    }
    return {
      totals,
      unpriced,
      availableCurrencyIds: [
        ...new Set(quotes.flatMap(({ quote }) => quote.currencyIds)),
      ].sort(),
    };
  }

  async getTotal(props: IGetTotalExecuteProps) {
    const entity = await this.findById({ id: props.id });
    if (entity?.offerId) {
      const lines = await this.find({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: entity.orderId }],
          },
        },
      });
      return this.offerTotals(lines, entity.id);
    }
    const { product } = this.module;
    const { attribute, productsToAttributes } = product.module;
    return new GetTotalService({
      findById: async () => entity,
      product,
      currency: this.modules.billing.currency,
      attribute,
      attributeKey: this.attributeKey,
      productsToAttributes,
      attributeKeysToAttributes:
        this.attributeKey.module.attributeKeysToAttributes,
      attributesToBillingModuleCurrencies:
        attribute.module.attributesToBillingModuleCurrencies,
    }).execute(props);
  }
}

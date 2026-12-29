import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { compileTariffFormula } from "@sps/backend-utils";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Repository } from "../../repository";

type TAttributeUpdate = Parameters<
  CRUDService<typeof Table.$inferSelect>["update"]
>[0];
type TAttributeUpdateResult = ReturnType<
  CRUDService<typeof Table.$inferSelect>["update"]
>;
type THttpUpdateGuard = (
  props: TAttributeUpdate,
  update: () => TAttributeUpdateResult,
) => TAttributeUpdateResult;

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  publishBankPrice(
    price: NonNullable<typeof Table.$inferInsert.bankPrice>,
    datetime: Date,
  ) {
    return super.insert({
      variant: "bank-price",
      adminTitle: price.sku,
      bankPrice: price,
      datetime,
    });
  }

  purchaseHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  protected assertWritable(
    record: { variant?: unknown; bankPrice?: unknown } | null,
  ) {
    if (record?.variant === "bank-price" || record?.bankPrice != null) {
      throw new Error(
        "Conflict error. Publish a new bank price to change its terms",
      );
    }
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    this.assertWritable(record);
  }

  private httpUpdateGuard?: THttpUpdateGuard;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  protected override insert(data: Record<string, unknown>) {
    this.assertWritable(data);
    this.validateFormula(data.formula);
    return super.insert(data);
  }

  override async update(props: TAttributeUpdate) {
    this.assertWritable(props.data);
    this.assertWritable(await this.findById({ id: props.id }));
    this.validateFormula(props.data.formula);
    return super.update(props);
  }

  configureHttpUpdateGuard(guard: THttpUpdateGuard) {
    this.httpUpdateGuard = guard;
  }

  updateFromHttp(props: TAttributeUpdate) {
    if (this.httpUpdateGuard) {
      return this.httpUpdateGuard(props, () => this.update(props));
    }
    return this.update(props);
  }

  private validateFormula(formula: unknown) {
    if (formula === undefined || formula === null) {
      return;
    }
    if (typeof formula !== "string") {
      throw new Error("Validation error. Formula must be text");
    }
    try {
      compileTariffFormula(formula);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Validation error. ${message}`);
    }
  }
}

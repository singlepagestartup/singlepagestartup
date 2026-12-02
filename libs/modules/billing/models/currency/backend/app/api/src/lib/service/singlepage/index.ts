import { createModules } from "@sps/billing/backend/app/api/src/lib/modules";
import "reflect-metadata";
import type { Repository } from "../../repository";
import { currencyPrecision } from "@sps/shared-utils";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;
  private precisionCheck?: (
    currencyId: string,
    digits: number,
  ) => Promise<void>;
  configurePrecisionCheck(
    check: (currencyId: string, digits: number) => Promise<void>,
  ) {
    this.precisionCheck = check;
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    if (
      props.data.minorUnitDigits === undefined &&
      props.data.slug === undefined
    ) {
      return super.update(props);
    }
    return withConsistencyTransaction(this.repository.db, async () => {
      const current = await this.repository.lock(props.id);
      if (!current) return null;
      const digits = currencyPrecision({ ...current, ...props.data });
      if (digits < currencyPrecision(current)) {
        await this.precisionCheck?.(current.id, digits);
      }
      return super.update(props);
    });
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}

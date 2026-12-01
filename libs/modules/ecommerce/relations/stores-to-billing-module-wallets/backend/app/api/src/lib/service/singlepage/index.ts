import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import {
  roles,
  Table,
  type TWalletRole,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import {
  Repository,
  type IAssignment,
  type IAssignmentFilter,
} from "../../repository";
import { z } from "zod";

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  constructor(@inject(DI.IRepository) readonly repository: Repository) {
    super(repository);
  }
  current(filter: IAssignmentFilter) {
    return this.repository.current(filter);
  }
  async assign(input: IAssignment) {
    const assignment = z
      .object({
        storeId: z.uuid(),
        walletId: z.uuid(),
        ownerId: z.uuid(),
        role: z.enum(roles),
        currencyId: z.uuid().optional(),
      })
      .strict()
      .parse(input);
    if ((assignment.role === "servicing") !== !assignment.currencyId) {
      throw new Error(
        "Validation error. Specify a currency for a Store settlement wallet and omit it for servicing",
      );
    }
    return this.repository.withLocks(
      [this.repository.key(assignment)],
      async () => {
        const filter =
          assignment.role === "servicing"
            ? { walletId: assignment.walletId, role: assignment.role }
            : {
                storeId: assignment.storeId,
                role: assignment.role,
                currencyId: assignment.currencyId,
              };
        const [old] = await this.current(filter);
        if (
          old?.walletId === assignment.walletId &&
          old.storeId === assignment.storeId &&
          old.ownerId === assignment.ownerId
        ) {
          return old;
        }
        const now = new Date();
        if (old) {
          await this.repository.close(old.id, now);
        }
        return this.repository.open(assignment, now);
      },
    );
  }
  async endAssignment({ id }: { id: string }) {
    const row = await this.findById({ id });
    if (!row) {
      throw new Error("Not Found error. Store wallet assignment not found");
    }
    return this.repository.withLocks(
      [
        this.repository.key({
          ...row,
          currencyId: row.currencyId ?? undefined,
        }),
      ],
      async () => {
        const closed = await this.repository.close(id, new Date());
        if (closed) {
          return closed;
        }
        return this.findById({ id });
      },
    );
  }
  async settlement(storeId: string, role: TWalletRole, currencyId: string) {
    const [specific] = await this.current({ storeId, role, currencyId });
    if (specific || (role !== "commission" && role !== "exchange")) {
      return specific;
    }
    const [shared] = await this.current({
      storeId,
      role: "bank-settlement",
      currencyId,
    });
    return shared;
  }
}

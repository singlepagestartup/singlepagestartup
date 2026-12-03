import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import {
  roles,
  Table,
  type TWalletRole,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Repository } from "../../repository";
import { z } from "zod";

interface IAssignmentFilter {
  walletIds?: string[];
  walletId?: string;
  storeId?: string;
  role?: TWalletRole;
  currencyId?: string;
}
interface IAssignment {
  walletId: string;
  storeId: string;
  role: TWalletRole;
  currencyId?: string;
}
const walletRole = z.enum(roles);

type AssignmentScope =
  | { role: "servicing"; walletId: string }
  | {
      role: Exclude<TWalletRole, "servicing">;
      storeId: string;
      currencyId: string;
    };

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  constructor(@inject(DI.IRepository) readonly repository: Repository) {
    super(repository);
  }
  async current(filter: IAssignmentFilter) {
    const { walletIds, role, ...fields } = filter;
    const matches = Object.entries(fields).flatMap(([column, value]) =>
      value === undefined ? [] : [{ column, method: "eq" as const, value }],
    );
    const rows = await this.find({
      params: {
        filters: {
          and: [
            { column: "endsAt", method: "isNull", value: null },
            {
              column: "variant",
              method: "inArray",
              value: role ? [role] : [...roles],
            },
            ...matches,
            ...(walletIds
              ? [
                  {
                    column: "walletId",
                    method: "inArray" as const,
                    value: walletIds,
                  },
                ]
              : []),
          ],
        },
      },
    });
    return rows.map((row) => ({ ...row, role: walletRole.parse(row.variant) }));
  }
  scope(assignment: {
    role: string;
    walletId: string;
    storeId: string;
    currencyId?: string | null;
  }): AssignmentScope {
    const role = walletRole.parse(assignment.role);
    if (role === "servicing") {
      return { role, walletId: assignment.walletId };
    }
    if (!assignment.currencyId) {
      throw new Error(
        "Validation error. Store settlement wallet requires a currency",
      );
    }
    return {
      role,
      storeId: assignment.storeId,
      currencyId: assignment.currencyId,
    };
  }
  withAssignmentLocks<T>(scopes: AssignmentScope[], run: () => Promise<T>) {
    const keys = scopes.map((scope) =>
      scope.role === "servicing"
        ? "servicing:" + scope.walletId
        : [scope.storeId, scope.role, scope.currencyId].join(":"),
    );
    return this.repository.withLocks(keys, run);
  }
  async assign(input: IAssignment) {
    const assignment = z
      .object({
        storeId: z.uuid(),
        walletId: z.uuid(),
        role: walletRole,
        currencyId: z.uuid().optional(),
      })
      .strict()
      .parse(input);
    if ((assignment.role === "servicing") !== !assignment.currencyId) {
      throw new Error(
        "Validation error. Specify a currency for a Store settlement wallet and omit it for servicing",
      );
    }
    const scope = this.scope(assignment);
    return this.withAssignmentLocks([scope], async () => {
      const [old] = await this.current(scope);
      if (
        old?.walletId === assignment.walletId &&
        old.storeId === assignment.storeId
      ) {
        return old;
      }
      const now = new Date();
      if (old) {
        await this.update({ id: old.id, data: { endsAt: now } });
      }
      const { role, ...fields } = assignment;
      const row = await this.create({
        data: { ...fields, variant: role, startsAt: now },
      });
      return { ...row, role };
    });
  }
  async endAssignment({ id }: { id: string }) {
    const row = await this.findById({ id });
    if (!row) {
      throw new Error("Not Found error. Store wallet assignment not found");
    }
    return this.withAssignmentLocks(
      [this.scope({ ...row, role: row.variant })],
      async () => {
        const current = await this.findById({ id });
        if (!current || current.endsAt) {
          return current;
        }
        return this.update({ id, data: { endsAt: new Date() } });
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

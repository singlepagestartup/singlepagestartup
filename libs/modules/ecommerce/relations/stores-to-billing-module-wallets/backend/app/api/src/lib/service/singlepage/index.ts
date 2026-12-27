import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import {
  roles,
  Table,
  type TWalletRole,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Repository } from "../../repository";
import { createService as createCurrencyLinks } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/backend/app/api/src/lib/bootstrap";
import { z } from "zod";

interface IAssignmentFilter {
  storeIds?: string[];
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
  private onSettlementChange?: (
    storeId: string,
    walletId: string,
  ) => Promise<void>;

  configureSettlementChange(
    callback: (storeId: string, walletId: string) => Promise<void>,
  ) {
    this.onSettlementChange = callback;
  }

  async settlementChanged(
    row: Pick<typeof Table.$inferSelect, "storeId" | "walletId" | "variant">,
  ) {
    if (row.variant !== "servicing")
      await this.onSettlementChange?.(row.storeId, row.walletId);
  }

  protected override insert(data: Record<string, unknown>) {
    if (!this.onSettlementChange || data.variant === "servicing")
      return super.insert(data);
    return this.repository.inTransaction(async () => {
      const row = await super.insert(data);
      await this.settlementChanged(row);
      return row;
    });
  }

  override update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    if (!this.onSettlementChange) return super.update(props);
    return this.repository.inTransaction(async () => {
      const before = await this.findById({ id: props.id });
      const after = await super.update(props);
      if (
        before &&
        after &&
        (before.storeId !== after.storeId ||
          before.walletId !== after.walletId ||
          before.variant !== after.variant ||
          Boolean(before.endsAt) !== Boolean(after.endsAt))
      ) {
        if (!before.endsAt) await this.settlementChanged(before);
        if (!after.endsAt) await this.settlementChanged(after);
      }
      return after;
    });
  }

  private get currencyLinks() {
    return createCurrencyLinks(this.appAssembly);
  }

  async lockWalletAssignments(walletIds: string[]) {
    const rows = await this.repository.lockWalletAssignments(walletIds);
    await this.currencyLinks.lockCurrencies(rows.map((row) => row.id));
  }
  async withCurrencies(assignments: (typeof Table.$inferSelect)[]) {
    const links = assignments.length
      ? await this.currencyLinks.find({
          params: {
            filters: {
              and: [
                {
                  column: "storesToBillingModuleWalletsId",
                  method: "inArray",
                  value: assignments.map(({ id }) => id),
                },
                { column: "variant", method: "eq", value: "settlement" },
              ],
            },
          },
        })
      : [];
    const currencies = new Map<string, string>();
    for (const link of links) {
      const current = currencies.get(link.storesToBillingModuleWalletsId);
      if (current && current !== link.billingModuleCurrencyId) {
        throw new Error(
          "Conflict error. Wallet assignment has multiple settlement currencies",
        );
      }
      currencies.set(
        link.storesToBillingModuleWalletsId,
        link.billingModuleCurrencyId,
      );
    }
    return assignments.map((assignment) => ({
      ...assignment,
      currencyId: currencies.get(assignment.id) ?? null,
    }));
  }

  async current(filter: IAssignmentFilter) {
    const { storeIds, walletIds, role, currencyId, ...fields } = filter;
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
            ...(storeIds
              ? [
                  {
                    column: "storeId",
                    method: "inArray" as const,
                    value: storeIds,
                  },
                ]
              : []),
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
    const assignments = await this.withCurrencies(rows);
    return assignments
      .filter(
        (row) => !currencyId || row.currencyId === currencyId.toLowerCase(),
      )
      .map((row) => ({ ...row, role: walletRole.parse(row.variant) }));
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
  withAssignmentLocks<T>(
    scopes: AssignmentScope[],
    run: () => Promise<T>,
    savepoint = false,
  ) {
    const keys = scopes.map((scope) =>
      scope.role === "servicing"
        ? "servicing:" + scope.walletId
        : [scope.storeId, scope.role, scope.currencyId].join(":"),
    );
    return this.repository.withLocks(
      keys.map((key) => key.toLowerCase()),
      run,
      savepoint,
    );
  }
  async assign(input: IAssignment) {
    const assignment = z
      .object({
        storeId: z.uuid().toLowerCase(),
        walletId: z.uuid().toLowerCase(),
        role: walletRole,
        currencyId: z.uuid().toLowerCase().optional(),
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
      const { role, currencyId, ...fields } = assignment;
      const row = await this.create({
        data: { ...fields, variant: role, startsAt: now },
      });
      if (currencyId) {
        await this.currencyLinks.create({
          data: {
            storesToBillingModuleWalletsId: row.id,
            billingModuleCurrencyId: currencyId,
            variant: "settlement",
          },
        });
      }
      return { ...row, role, currencyId: currencyId ?? null };
    });
  }
  async endAssignment({ id }: { id: string }) {
    const row = await this.findById({ id });
    if (!row) {
      throw new Error("Not Found error. Store wallet assignment not found");
    }
    const [assignment] = await this.withCurrencies([row]);
    return this.withAssignmentLocks(
      [this.scope({ ...assignment, role: row.variant })],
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

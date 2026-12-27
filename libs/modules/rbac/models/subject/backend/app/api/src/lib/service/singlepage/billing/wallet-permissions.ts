import { route, walletPaths } from "@sps/rbac/models/subject/sdk/model";
import type { SubjectServiceDependencies } from "../index";

interface IGrant {
  path: string;
  method: "GET" | "POST" | "PATCH";
}

// The actor varies across members of one store role. Store and wallet IDs
// are literal. A request may refer to a different order or recipient.
export function storePath(storeId: string) {
  return route + "/[rbac.subjects.id]/ecommerce-module/stores/" + storeId;
}

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<"protectedContent">,
  ) {}

  async grant(roleId: string, actions: readonly IGrant[]) {
    const { role } = this.subject.module;
    await role.lockForGrant([roleId]);
    const { permission, rolesToPermissions } = role.module;
    const { permissions, links } = await this.subject.protectedContent.grants(
      actions.map(({ path }) => path),
      ["GET", "POST", "PATCH"],
    );
    // A project may have intentionally narrowed one action. Repeating an
    // assignment for a second currency must not regrant it.
    if (links.some((row) => row.roleId === roleId)) return;
    const missing: { id: string }[] = [];
    for (const { method, path } of actions) {
      const row = permissions.find(
        (p) => p.method === method && p.path === path,
      );
      if (!row) {
        missing.push(
          await permission.create({ data: { method, path, type: "HTTP" } }),
        );
      } else {
        missing.push(row);
      }
    }
    if (missing.length)
      await rolesToPermissions.grantPermissions([roleId], missing);
  }

  private actions(base: string, isStore: boolean): IGrant[] {
    return [
      { method: "GET", path: base },
      { method: "GET", path: base + "/history" },
      { method: "PATCH", path: base + "/currency-policy" },
      { method: "POST", path: base + "/servicing" },
      {
        method: "PATCH",
        path:
          base +
          "/servicing/[ecommerce.stores-to-billing-module-wallets.id]/end",
      },
      ...[
        "transfers/quote",
        "transfers/confirm",
        "exchanges/quote",
        "exchanges/confirm",
        "store-funding/[ecommerce.funding-stores.id]/quote",
        "store-funding/[ecommerce.funding-stores.id]/confirm",
        "orders/[ecommerce.orders.id]/payments/prepare",
        "orders/[ecommerce.orders.id]/payments/confirm",
        ...(isStore ? ["payouts/quote", "payouts/confirm"] : []),
      ].map((suffix) => ({
        method: "POST" as const,
        path: base + "/" + suffix,
      })),
    ];
  }

  async personal(subjectId: string, walletId: string) {
    const access = this.subject.protectedContent;
    const roleId = await access.personalRoleId(subjectId);
    const base = route + "/" + subjectId + walletPaths.wallet({ walletId });
    await this.grant(roleId, this.actions(base, false));
  }

  async store(
    roleId: string,
    storeId: string,
    walletId: string,
    active: boolean,
  ) {
    const actions = this.actions(
      storePath(storeId) + "/billing-module/wallets/" + walletId,
      true,
    );
    if (active) return this.grant(roleId, actions);
    const { permission, rolesToPermissions } = this.subject.module.role.module;
    const { permissions, links } = await this.subject.protectedContent.grants(
      actions.map(({ path }) => path),
      ["GET", "POST", "PATCH"],
    );
    for (const item of permissions) {
      if (
        !actions.some((a) => a.method === item.method && a.path === item.path)
      )
        continue;
      const grants = links.filter((link) => link.permissionId === item.id);
      const admin = grants.find((link) => link.roleId === roleId);
      if (!admin) continue;
      await rolesToPermissions.delete({ id: admin.id });
      if (grants.length === 1) await permission.delete({ id: item.id });
    }
  }
}

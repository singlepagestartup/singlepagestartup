import type { SubjectServiceDependencies } from "../index";
import { storePath } from "./wallet-permissions";

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "protectedContent" | "walletPermissions"
    >,
  ) {}

  // The store's collection permission identifies its admin role even when
  // there are no owners. A display name or slug never authorizes a caller.
  private async roleFor(storeId: string) {
    const { role } = this.subject.module;
    const store = storePath(storeId);
    const base = store + "/billing-module";
    const collection = base + "/wallets";
    const { links } = await this.subject.protectedContent.grants(
      [collection],
      ["GET"],
    );
    const matches = links.length
      ? await role.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: links.map((link) => link.roleId),
                },
                { column: "variant", method: "eq", value: "store-admin" },
              ],
            },
          },
        })
      : [];
    if (matches.length > 1 || matches[0]?.availableOnRegistration)
      throw new Error("Conflict error. Invalid store administrator role");
    if (matches[0]) return matches[0].id;

    const created = await role.create({
      data: {
        slug: "store-admin-" + storeId,
        title: "Store administrator " + storeId,
        variant: "store-admin",
        availableOnRegistration: false,
      },
    });
    await this.subject.walletPermissions.grant(created.id, [
      { method: "GET", path: collection },
      { method: "GET", path: base + "/wallet-assignments" },
      { method: "POST", path: base + "/wallet-assignments" },
      { method: "POST", path: base + "/revenue-accounts" },
      {
        method: "PATCH",
        path:
          base +
          "/wallet-assignments/[ecommerce.stores-to-billing-module-wallets.id]/end",
      },
      {
        method: "GET",
        path: store + "/offers/[ecommerce.stores-to-products.id]/price-history",
      },
      {
        method: "POST",
        path: store + "/offers/[ecommerce.stores-to-products.id]/prices",
      },
      { method: "GET", path: store + "/orders/[ecommerce.orders.id]/payments" },
      {
        method: "POST",
        path: store + "/orders/[ecommerce.orders.id]/payout-allocations",
      },
      {
        method: "POST",
        path: store + "/orders/[ecommerce.orders.id]/work-expenses",
      },
    ]);
    return created.id;
  }

  membership(storeId: string, subjectId: string) {
    const { role, subjectsToEcommerceModuleStores, subjectsToRoles } =
      this.subject.module;
    return role.withGrantLock("store-admin:" + storeId, async () => {
      const roleId = await this.roleFor(storeId);
      const [owner] = await subjectsToEcommerceModuleStores.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subjectId },
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: storeId,
              },
              { column: "variant", method: "eq", value: "owner" },
            ],
          },
          limit: 1,
        },
      });
      const [member] = await subjectsToRoles.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subjectId },
              { column: "roleId", method: "eq", value: roleId },
            ],
          },
          limit: 1,
        },
      });
      if (owner && !member)
        await subjectsToRoles.create({ data: { subjectId, roleId } });
      if (!owner && member) await subjectsToRoles.delete({ id: member.id });
    });
  }

  settlement(storeId: string, walletId: string) {
    return this.subject.module.role.withGrantLock(
      "store-admin:" + storeId,
      async () => {
        const roleId = await this.roleFor(storeId);
        const rows =
          await this.subject.modules.ecommerce.storesToBillingModuleWallets.current(
            { storeId, walletId },
          );
        await this.subject.walletPermissions.store(
          roleId,
          storeId,
          walletId,
          rows.some((row) => row.role !== "servicing"),
        );
      },
    );
  }
}

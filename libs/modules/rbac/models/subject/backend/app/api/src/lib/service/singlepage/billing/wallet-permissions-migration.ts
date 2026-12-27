import { route, walletPaths } from "@sps/rbac/models/subject/sdk/model";
import { storePath } from "./wallet-permissions";
import type { SubjectServiceDependencies } from "../index";
import { PersonalWallet } from "../../startup/billing/accounts/access/personal-wallet";

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "repository" | "storeAdministrators" | "walletPermissions" | "findById"
    >,
  ) {}

  async execute(apply = false) {
    const rollback = new Error("Dry run");
    const counts = { apply, owners: 0, settlements: 0, personal: 0 };
    try {
      await this.subject.repository.withGrantTransaction(async () => {
        const {
          subjectsToEcommerceModuleStores,
          subjectsToBillingModuleWallets,
        } = this.subject.module;
        const admins = this.subject.storeAdministrators;
        const { permission } = this.subject.module.role.module;
        // Count archived reads too. A rerun must respect a deliberate revocation.
        const hasHistory = async (path: string) =>
          (await permission.storedReads([path])).length > 0;
        const configured = new Set<string>();
        const memberships = await subjectsToEcommerceModuleStores.find({
          params: {
            filters: {
              and: [{ column: "variant", method: "eq", value: "owner" }],
            },
          },
        });
        for (const link of memberships) {
          const id = link.ecommerceModuleStoreId;
          if (
            !configured.has(id) &&
            (await hasHistory(storePath(id) + "/billing-module/wallets"))
          )
            continue;
          configured.add(id);
          await admins.membership(id, link.subjectId);
          counts.owners++;
        }
        const assignments =
          await this.subject.modules.ecommerce.storesToBillingModuleWallets.current(
            {},
          );
        const wallets = new Set<string>();
        for (const row of assignments) {
          const key = row.storeId + "/" + row.walletId;
          if (row.role === "servicing" || wallets.has(key)) continue;
          wallets.add(key);
          if (
            await hasHistory(
              storePath(row.storeId) +
                "/billing-module/wallets/" +
                row.walletId,
            )
          )
            continue;
          await admins.settlement(row.storeId, row.walletId);
          counts.settlements++;
        }
        const owners = await subjectsToBillingModuleWallets.find();
        const personal = new PersonalWallet(this.subject);
        for (const id of new Set(owners.map((link) => link.subjectId))) {
          for (const link of await personal.read(id)) {
            if (
              await hasHistory(
                route +
                  "/" +
                  id +
                  walletPaths.wallet({ walletId: link.billingModuleWalletId }),
              )
            )
              continue;
            await this.subject.walletPermissions.personal(
              id,
              link.billingModuleWalletId,
            );
            counts.personal++;
          }
        }
        if (!apply) throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
    return counts;
  }
}

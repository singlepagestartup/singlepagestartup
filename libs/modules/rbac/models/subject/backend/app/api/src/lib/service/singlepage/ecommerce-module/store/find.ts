import type { IModel as IStore } from "@sps/ecommerce/models/store/sdk/model";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, storeSlug?: string, tasks?: boolean) {
    const storeService = this.subject.modules.ecommerce.store;
    let exactStore: IStore | undefined;
    if (storeSlug !== undefined) {
      [exactStore] = await storeService.find({
        params: {
          limit: 1,
          filters: {
            and: [{ column: "slug", method: "eq", value: storeSlug }],
          },
        },
      });
      if (!exactStore) {
        return [];
      }
    }

    const grants = await this.subject.storeAccess.grants({
      subjectId: actorId,
      storeId: exactStore?.id,
    });
    const storeIds = [
      ...new Set(
        grants
          .filter((grant) => this.subject.storeAccess.isManager(grant.variant))
          .map((grant) => grant.ecommerceModuleStoreId),
      ),
    ];
    const assignedWorker =
      tasks &&
      exactStore &&
      grants.some(({ variant }) => variant === "crm-worker");
    if (!storeIds.length && !assignedWorker) {
      return [];
    }

    let stores: IStore[];
    if (exactStore) {
      stores = [exactStore];
    } else {
      const grantedStores = await storeService.find({
        params: {
          filters: {
            and: [{ column: "id", method: "inArray", value: storeIds }],
          },
        },
      });
      const byId = new Map(grantedStores.map((store) => [store.id, store]));
      stores = storeIds.flatMap((id) => byId.get(id) ?? []);
    }
    const rows = stores.map((store) => {
      const storeGrants = grants.filter(
        ({ ecommerceModuleStoreId }) => ecommerceModuleStoreId === store.id,
      );
      const variants = [
        ...new Set(storeGrants.map(({ variant }) => variant)),
      ].sort();
      return {
        id: store.id,
        title: store.title?.ru || store.title?.en || store.adminTitle,
        slug: store.slug,
        variants,
      };
    });
    if (exactStore || !rows.length) {
      return rows;
    }
    const ids = rows.map(({ id }) => id);
    const costVisibleIds = rows
      .filter(
        ({ variants }) =>
          variants.includes("owner") ||
          variants.includes("crm-manager-finance"),
      )
      .map(({ id }) => id);
    const [products, employees] = await Promise.all([
      this.subject.catalogRead.storeProductCounts(ids, costVisibleIds),
      this.subject.catalogRead.storeEmployeeCounts(
        ids,
        this.subject.storeAccess.employeeVariants,
      ),
    ]);
    const productCounts = new Map(
      products.map(({ storeId, count }) => [storeId, count]),
    );
    const employeeCounts = new Map(
      employees.map(({ storeId, count }) => [storeId, count]),
    );
    return rows.map((row) => ({
      ...row,
      productCount: productCounts.get(row.id) ?? 0,
      employeeCount: employeeCounts.get(row.id) ?? 0,
    }));
  }
}

import type { IStoreMembership } from "@sps/rbac/models/subject/sdk/model";

export function storeMembership(store?: Pick<IStoreMembership, "variants">) {
  const variants = store?.variants ?? [];
  const owner = variants.includes("owner");
  const finance = variants.includes("crm-manager-finance");
  return {
    owner,
    manager: owner || finance || variants.includes("crm-manager"),
    finance: owner || finance,
  };
}

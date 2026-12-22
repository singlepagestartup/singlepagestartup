import { createHash } from "node:crypto";
import type { IModel as IProductRole } from "@sps/rbac/relations/roles-to-ecommerce-module-products/sdk/model";
import type { SubjectServiceDependencies } from "../../index";

export async function findProductRoles(
  role: SubjectServiceDependencies["module"]["role"],
  productIds: string[],
) {
  if (!productIds.length) {
    return [];
  }
  return role.module.rolesToEcommerceModuleProducts.find({
    params: {
      filters: {
        and: [
          {
            column: "ecommerceModuleProductId",
            method: "inArray",
            value: productIds,
          },
        ],
      },
    },
  });
}

export function productRolesDigest(roles: IProductRole[]) {
  const keys = new Set(
    roles.map(({ ecommerceModuleProductId, roleId, variant }) =>
      JSON.stringify([ecommerceModuleProductId, roleId, variant ?? "default"]),
    ),
  );
  return createHash("sha256")
    .update(JSON.stringify([...keys].sort()))
    .digest("hex");
}

export async function walletProductRoleScope(
  service: SubjectServiceDependencies,
  orderId: string,
) {
  const lines = await service.modules.ecommerce.ordersToProducts.findSelection({
    params: {
      filters: { and: [{ column: "orderId", method: "eq", value: orderId }] },
    },
  });
  const productIds = lines
    .filter(({ parentLineId }) => !parentLineId)
    .map(({ productId }) => productId);
  const roles = await findProductRoles(service.module.role, productIds);
  return {
    digest: productRolesDigest(roles),
    roleIds: [...new Set(roles.map((role) => role.roleId))].sort(),
  };
}

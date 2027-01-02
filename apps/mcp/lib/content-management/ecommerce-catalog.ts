import { z } from "zod";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  catalogCreateOfferSchema,
  catalogSetAttributeSchema,
} from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

export const EcommerceOfferCreateInputSchema = z
  .object({
    subjectId: z.uuid(),
    data: catalogCreateOfferSchema.safeExtend({ storeId: z.uuid() }),
    dryRun: z.boolean().default(true),
  })
  .strict();
export const EcommerceCatalogAttributeSetInputSchema = z
  .object({
    subjectId: z.uuid(),
    data: catalogSetAttributeSchema,
    dryRun: z.boolean().default(true),
  })
  .strict();

export async function createEcommerceOffer(
  input: unknown,
  authHeaders: Record<string, string>,
) {
  const parsed = EcommerceOfferCreateInputSchema.parse(input);
  if (parsed.dryRun) {
    return {
      operation: "ecommerce-offer-create",
      subjectId: parsed.subjectId,
      data: parsed.data,
      dryRun: true,
    };
  }
  const { storeId, productId, product, ...data } = parsed.data;
  const scope = {
    id: parsed.subjectId,
    ecommerceModuleStoreId: storeId,
    options: { headers: authHeaders },
  };
  if (product)
    return rbacModuleSubjectApi.ecommerceModuleStoreFindByIdProductCreate({
      ...scope,
      data: { ...data, product },
    });
  if (!productId) throw new Error("Choose a product.");
  return rbacModuleSubjectApi.ecommerceModuleStoreFindByIdProductFindByIdOfferCreate(
    { ...scope, ecommerceModuleProductId: productId, data },
  );
}

export async function setEcommerceCatalogueAttribute(
  input: unknown,
  authHeaders: Record<string, string>,
) {
  const parsed = EcommerceCatalogAttributeSetInputSchema.parse(input);
  if (parsed.dryRun) {
    return {
      operation: "ecommerce-catalogue-attribute-set",
      subjectId: parsed.subjectId,
      data: parsed.data,
      dryRun: true,
    };
  }
  const { owner, ...data } = parsed.data;
  const scope = { id: parsed.subjectId, options: { headers: authHeaders } };
  if (owner.type === "store") {
    return rbacModuleSubjectApi.ecommerceModuleStoreFindByIdAttributeSet({
      ...scope,
      ecommerceModuleStoreId: owner.id,
      data,
    });
  }
  if (owner.type === "product") {
    return rbacModuleSubjectApi.ecommerceModuleProductFindByIdAttributeSet({
      ...scope,
      ecommerceModuleProductId: owner.id,
      data,
    });
  }
  // Existing MCP callers only send an offer ID. Resolve its parent as the caller.
  const catalogue =
    await rbacModuleSubjectApi.ecommerceModuleCatalogContext(scope);
  const offer = catalogue.offers.find(
    ({ id }) => id === owner.id.toLowerCase(),
  );
  if (!offer)
    throw new Error("Offer is unavailable in this seller's catalogue");
  return rbacModuleSubjectApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet(
    {
      ...scope,
      ecommerceModuleStoreId: offer.storeId,
      ecommerceModuleOfferId: offer.id,
      data,
    },
  );
}

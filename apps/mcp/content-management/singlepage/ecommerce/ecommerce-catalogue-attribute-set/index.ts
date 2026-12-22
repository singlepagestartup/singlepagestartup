import { defineTool } from "../../../registrations";
import {
  EcommerceCatalogAttributeSetInputSchema,
  setEcommerceCatalogueAttribute,
} from "../../../../lib/content-management/ecommerce-catalog";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const ecommerceCatalogueAttributeSetTool = defineTool(
  "ecommerce-catalogue-attribute-set",
  {
    title: "Set a seller catalogue attribute",
    description:
      "Set a Store rate, a Product formula or an offer price/stock through the owning seller. Stock changes check active reservations. dryRun defaults to true.",
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: EcommerceCatalogAttributeSetInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const result = await setEcommerceCatalogueAttribute(
        args,
        getMcpAuthHeaders(extra),
      );
      return okResponse("ecommerce-catalogue-attribute-set", result);
    }),
);

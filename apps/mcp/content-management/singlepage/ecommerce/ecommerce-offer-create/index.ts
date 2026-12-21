import { defineTool } from "../../../registrations";
import {
  EcommerceOfferCreateInputSchema,
  createEcommerceOffer,
} from "../../../../lib/content-management/ecommerce-catalog";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const ecommerceOfferCreateTool = defineTool(
  "ecommerce-offer-create",
  {
    title: "Create a seller offer",
    description:
      "Create an offer for an existing Product, or atomically create a Product, its owner grant, offer, prices and stock. Uses the signed-in Subject and checks Store ownership. dryRun defaults to true.",
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: EcommerceOfferCreateInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const result = await createEcommerceOffer(args, getMcpAuthHeaders(extra));
      return okResponse("ecommerce-offer-create", result);
    }),
);

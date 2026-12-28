import type { Context } from "hono";
import type { Service } from "../../../../../service/singlepage/ecommerce/catalog/offer/compose";
import { catalogSubjectId, catalogError } from "../input";
import { storeProductCreateOfferSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";
import { STORE_PRODUCT_CREATE_MAX_IMAGES } from "@sps/shared-utils";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const subjectId = catalogSubjectId(c);
      const images: File[] = [];
      let body: unknown;
      if (
        c.req
          .header("Content-Type")
          ?.toLowerCase()
          .startsWith("multipart/form-data")
      ) {
        const form = await c.req.formData().catch(() => undefined);
        const fields = form?.getAll("data");
        if (!form || fields?.length !== 1 || typeof fields[0] !== "string") {
          throw new Error("Validation error. Expected one offer data field");
        }
        for (const [name, field] of form.entries()) {
          if (name === "data") {
            continue;
          }
          if (
            name !== "images" ||
            typeof field === "string" ||
            images.length >= STORE_PRODUCT_CREATE_MAX_IMAGES
          ) {
            throw new Error("Validation error. Invalid offer image selection");
          }
          images.push(field);
        }
        try {
          body = { data: JSON.parse(fields[0]) };
        } catch {
          throw new Error("Validation error. Invalid offer creation data");
        }
      } else {
        body = await c.req.json().catch(() => undefined);
      }
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).length !== 1 ||
        !("data" in body)
      ) {
        throw new Error("Validation error. Expected a catalogue data envelope");
      }

      const parsed = storeProductCreateOfferSchema.safeParse(body.data);
      if (!parsed.success) {
        throw new Error("Validation error. Invalid offer creation values");
      }
      const data = await this.service.execute(subjectId, parsed.data, images);
      return c.json({ data }, 201);
    } catch (error) {
      catalogError(error);
    }
  }
}

import type { Context } from "hono";
import type { Service } from "../../../../../service/singlepage/ecommerce/catalog/attribute/set";
import { catalogSubjectId, catalogError } from "../input";
import { catalogSetAttributeSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const subjectId = catalogSubjectId(c);
      const body: unknown = await c.req.json().catch(() => undefined);
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).length !== 1 ||
        !("data" in body)
      ) {
        throw new Error("Validation error. Expected a catalogue data envelope");
      }
      const parsed = catalogSetAttributeSchema.safeParse(body.data);
      if (!parsed.success)
        throw new Error("Validation error. Invalid catalogue attribute values");
      const data = await this.service.execute(subjectId, parsed.data);
      return c.json({ data });
    } catch (error) {
      catalogError(error);
    }
  }
}

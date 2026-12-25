import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType } from "@sps/backend-utils";
import { RBAC_PUBLIC_CONTEXT_KEY, UUID_VALUE_REGEX } from "@sps/shared-utils";
import type { IService } from "../../../../service";
import { applyOutputSchema } from "../../../../output-schema";
import {
  recordRouteFor,
  withRecordReadScope,
} from "../../../../repository/database/record-access";

const restore = z.object({ deletedAt: z.string().datetime() }).strict();
const destroy = restore.extend({ confirm: z.literal(true) }).strict();

export class Handler<T extends Record<string, unknown>> {
  constructor(
    private readonly service: IService<T>,
    private readonly operation: "restore" | "destroy",
  ) {}

  async execute(c: Context): Promise<Response> {
    try {
      c.header("Cache-Control", "private, no-store");
      const id = c.req.param("uuid");
      const repository = this.service.repository;
      const route = recordRouteFor(repository?.configuration?.repository);
      if (
        !route ||
        c.get("deletedRecordAction") !== this.operation ||
        c.get(RBAC_PUBLIC_CONTEXT_KEY) !== false
      ) {
        throw new Error("Permission error. Missing deleted record grant");
      }
      const payload = await c.req.json().catch(() => undefined);
      const parsed = (
        this.operation === "restore" ? restore : destroy
      ).safeParse(payload);
      if (!id || !UUID_VALUE_REGEX.test(id) || !parsed.success) {
        throw new Error(
          "Validation error. Invalid deletion timestamp or missing confirmation",
        );
      }
      const deletedAt = parsed.data.deletedAt;
      const result = await withRecordReadScope(
        route,
        c,
        async () => {
          if (this.operation === "destroy" && this.service.destroy) {
            return this.service.destroy({ id, deletedAt, confirm: true });
          }
          if (this.operation === "restore" && this.service.restore) {
            const restored = await this.service.restore({ id, deletedAt });
            return applyOutputSchema({
              c,
              service: this.service,
              data: restored,
            });
          }
          throw new Error("Not Found error. Unsupported record operation");
        },
        true,
        repository?.appAssembly,
      );
      return c.json({ data: result });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}

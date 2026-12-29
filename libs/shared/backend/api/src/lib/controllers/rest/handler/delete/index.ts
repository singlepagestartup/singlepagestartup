import "reflect-metadata";
import { HTTPException } from "hono/http-exception";
import { Context } from "hono";
import { inject, injectable } from "inversify";
import { DI } from "../../../../di/constants";
import { type IService } from "../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";
import { RBAC_PUBLIC_CONTEXT_KEY, UUID_VALUE_REGEX } from "@sps/shared-utils";
import { applyOutputSchema } from "../../../../output-schema";
import { recordRouteFor } from "../../../../repository/database/record-access";

@injectable()
export class Handler<
  C extends Context,
  SCHEMA extends Record<string, unknown>,
> {
  constructor(@inject(DI.IService) private service: IService<SCHEMA>) {}

  async execute(
    c: C,
    { cascade = false }: { cascade?: boolean } = {},
  ): Promise<Response> {
    try {
      const uuid = c.req.param("uuid");

      if (!uuid || (cascade && !UUID_VALUE_REGEX.test(uuid))) {
        throw new Error("Validation error. Invalid id. Got: " + uuid);
      }

      // Only a separately authorized route can request a cascade. Never
      // silently downgrade an ambiguous request to a single-record deletion.
      if (c.req.query("cascade") !== undefined || c.req.raw.body !== null) {
        throw new Error(
          "Validation error. Use the delete route without a body or cascade parameter",
        );
      }
      if (cascade) {
        c.header("Cache-Control", "private, no-store");
        const route = recordRouteFor(
          this.service.repository?.configuration?.repository,
        );
        if (
          !route ||
          c.req.path !== route + "/cascade/" + uuid ||
          c.get(RBAC_PUBLIC_CONTEXT_KEY) !== false
        ) {
          throw new Error("Permission error. Missing private cascade grant");
        }
        if (!this.service.supportsCascade?.()) {
          throw new Error(
            "Conflict error. Cascade deletion is not configured for this resource",
          );
        }
      }
      const data = await this.service.delete(
        cascade ? { id: uuid, cascade: true } : { id: uuid },
      );

      return c.json({
        data: applyOutputSchema({ c, service: this.service, data }),
      });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}

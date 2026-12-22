import { getHttpErrorType } from "@sps/backend-utils";
import { api as rbacModuleExecutionApi } from "@sps/rbac/models/execution/sdk/server";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

export class Handler {
  async execute(c: Context): Promise<Response> {
    try {
      const headers = new Headers();
      for (const name of ["Authorization", "X-RBAC-SECRET-KEY"]) {
        const value = c.req.header(name);
        if (value) {
          headers.set(name, value);
        }
      }
      await rbacModuleExecutionApi.runCron({
        options: { headers, redirect: "error" },
      });
      return c.body(null, 204);
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}

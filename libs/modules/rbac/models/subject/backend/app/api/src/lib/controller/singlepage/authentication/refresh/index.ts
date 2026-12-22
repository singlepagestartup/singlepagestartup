import { browserSession, sessionResponse, readRefreshCookie } from "../session";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../service";
import { getHttpErrorType } from "@sps/backend-utils";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const session = browserSession(c);
      const refresh = session
        ? readRefreshCookie(c, session)
        : await this.readRefreshBody(c);
      const entity = await this.service.refresh({ refresh });

      return sessionResponse(c, session, entity);
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  private async readRefreshBody(c: Context) {
    const body = await c.req.parseBody();

    if (typeof body["data"] !== "string") {
      throw new Error("Validation error. Invalid request body");
    }

    const data = JSON.parse(body["data"]);

    if (typeof data?.refresh !== "string" || !data.refresh) {
      throw new Error("Validation error. No refresh token provided");
    }

    return data.refresh;
  }
}

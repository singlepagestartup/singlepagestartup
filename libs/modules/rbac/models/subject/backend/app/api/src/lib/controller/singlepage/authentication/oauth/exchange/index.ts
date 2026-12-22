import { browserSession, sessionResponse } from "../../session";
import { RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY } from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../service";
import { deleteCookie, getCookie } from "hono/cookie";
import { authorization, getHttpErrorType } from "@sps/backend-utils";
import { exchangeCodeCookieName } from "../cookie";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const session = browserSession(c);
      const code = await this.getExchangeCode(c);

      if (!code) {
        throw new Error("Validation error. OAuth exchange code is required");
      }

      let entity: Awaited<ReturnType<Service["authenticationOAuthExchange"]>>;

      try {
        entity = await this.service.authenticationOAuthExchange({
          guestToken: authorization(c),
          code,
        });
      } catch (error: any) {
        // The code is single use either way: a failed redemption must not
        // leave it in the browser to be replayed.
        deleteCookie(c, exchangeCodeCookieName, { path: "/" });

        throw error;
      }

      deleteCookie(c, exchangeCodeCookieName, { path: "/" });

      return sessionResponse(c, session, entity);
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  /**
   * The cookie is the supported source. The request body is read only while
   * `RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY` is on, which is the one-release escape
   * hatch for a deployment whose API and host are not on the same site.
   */
  protected async getExchangeCode(c: Context) {
    const cookieCode = getCookie(c, exchangeCodeCookieName);

    if (cookieCode) {
      return cookieCode;
    }

    if (!RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY) {
      return undefined;
    }

    const body = (await c.req.parseBody().catch(() => ({}))) as Record<
      string,
      string | File
    >;

    if (typeof body["data"] !== "string") {
      return undefined;
    }

    const data = JSON.parse(body["data"]);

    if (!data.code || typeof data.code !== "string") {
      return undefined;
    }

    return data.code;
  }
}

import { PRIVATE_RESPONSE_CONTEXT_KEY } from "@sps/shared-utils";
import type { Context } from "hono";
import type { Service } from "../../service";

export class Handler {
  constructor(private readonly service: Service["diagnostics"]) {}

  private params(c: Context) {
    c.header("Cache-Control", "private, no-store");
    c.set(PRIVATE_RESPONSE_CONTEXT_KEY, true);
    return new URL(c.req.url).searchParams;
  }

  async events(c: Context) {
    const data = await this.service.events(this.params(c));
    return c.json({ data });
  }

  async summary(c: Context) {
    const data = await this.service.summary(this.params(c));
    return c.json({ data });
  }

  async detail(c: Context) {
    const data = await this.service.detail(
      c.req.param("eventId") ?? "",
      this.params(c),
    );
    return c.json({ data });
  }
}

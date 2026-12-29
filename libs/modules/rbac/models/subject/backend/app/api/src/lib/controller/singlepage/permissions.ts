import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../service";

const request = z
  .object({
    data: z
      .object({ route: z.string().min(1), id: z.string().uuid() })
      .strict(),
  })
  .strict();

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context) {
    const parsed = request.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      throw new HTTPException(400, {
        message: "Invalid public read permission request",
      });
    }
    const { route, id } = parsed.data.data;
    const data = await this.service.recordAccess.createPublicReadPermission(
      route,
      id,
    );
    return c.json({ data });
  }
}

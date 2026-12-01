import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../service";

const historyQuery = z
  .object({
    baseCurrencyId: z.uuid(),
    quoteCurrencyId: z.uuid(),
    provider: z.string().trim().min(1).max(100),
    from: z.iso
      .datetime({ offset: true })
      .transform((value) => new Date(value)),
    to: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
    limit: z.coerce.number().int().min(1).max(1000).default(1000),
  })
  .refine(
    (value) =>
      value.from < value.to && value.baseCurrencyId !== value.quoteCurrencyId,
  );

export class RateHandler {
  constructor(
    private readonly service: Pick<Service, "refreshRates" | "rateHistory">,
  ) {}

  async refresh(c: Context) {
    const id = z.uuid().safeParse(c.req.param("uuid"));
    if (!id.success) {
      throw new HTTPException(400, { message: "Invalid currency id" });
    }
    const result = await this.service.refreshRates(id.data);
    return c.json({ data: result });
  }

  async history(c: Context) {
    const input = historyQuery.safeParse({
      ...c.req.query(),
      baseCurrencyId: c.req.param("uuid"),
    });
    if (!input.success) {
      throw new HTTPException(400, { message: "Invalid rate history query" });
    }
    const data = await this.service.rateHistory(input.data);
    c.header("Cache-Control", "private, no-store");
    return c.json({ data });
  }
}

export class CandleHandler {
  constructor(private readonly service: Pick<Service, "dailyCandles">) {}
  async read(c: Context) {
    const parsed = z
      .object({
        pairId: z.uuid(),
        baseCurrencyId: z.uuid(),
        provider: z.string().trim().min(1).max(100),
        priceKind: z.enum(["reference", "bid", "ask"]).default("reference"),
        from: z.iso
          .datetime({ offset: true })
          .transform((value) => new Date(value)),
        to: z.iso
          .datetime({ offset: true })
          .transform((value) => new Date(value)),
        limit: z.coerce.number().int().min(1).max(1000).default(1000),
      })
      .safeParse({ ...c.req.query(), baseCurrencyId: c.req.param("uuid") });
    if (!parsed.success) {
      throw new HTTPException(400, { message: "Invalid daily candle query" });
    }
    const data = await this.service.dailyCandles(parsed.data);
    c.header("Cache-Control", "private, no-store");
    return c.json({ data });
  }
}

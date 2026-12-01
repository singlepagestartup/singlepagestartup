import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/currency/backend/repository/database";
import { RequestRateRefresh } from "../../../../../middlewares";
import type { Service } from "../../service";
import { RateHandler, CandleHandler } from "./rates";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  constructor(@inject(DI.IService) service: Service) {
    super(service);
    const rates = new RateHandler(service);
    const candles = new CandleHandler(service);
    this.bindHttpRoutes([
      ...this.httpRoutes,
      {
        method: "GET",
        path: "/:uuid/rates/candles",
        handler: (c) => candles.read(c),
      },
      {
        method: "POST",
        path: "/:uuid/rates/refresh",
        middlewares: [new RequestRateRefresh().init()],
        handler: (c) => rates.refresh(c),
      },
      {
        method: "GET",
        path: "/:uuid/rates",
        handler: (c) => rates.history(c),
      },
    ]);
  }
}

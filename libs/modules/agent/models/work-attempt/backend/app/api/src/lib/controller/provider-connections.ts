import { Hono } from "hono";
import { z } from "zod";
import { RequestSubjectIdOwner } from "@sps/rbac/models/subject/backend/app/middlewares";
import { Handler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/provider-connections";
import {
  connectionCommand,
  reservationConnectionCommand,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { Service } from "../service";
import { ProviderConnections } from "../service/singlepage/provider-connections";

export function providerConnectionRoutes(work: Service) {
  const handler = new Handler(work.modules.rbac.subject);
  const connections = new ProviderConnections(work);
  const command = z.union([reservationConnectionCommand, connectionCommand]);
  return new Hono().on(
    ["GET", "POST"],
    "/:id/stores/:storeId/provider-connections",
    new RequestSubjectIdOwner().init({ requireJwt: true }),
    async (c) => {
      try {
        const request = await handler.readRequest(c, command);
        if (request.method === "GET") {
          const data = await connections.list(
            request.id,
            request.storeId,
            request.before,
          );
          return c.json({ data });
        }
        const { id } = await connections.change(request.id, request.command);
        return c.json({ data: { id } });
      } catch (error) {
        throw handler.httpError(error);
      }
    },
  );
}

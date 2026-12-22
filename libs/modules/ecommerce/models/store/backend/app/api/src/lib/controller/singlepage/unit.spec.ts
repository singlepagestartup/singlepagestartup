/**
 * BDD Scenario: reading a store catalog.
 * Given a store with a known UUID, when a caller requests its catalog,
 * then only that UUID reaches the service. A store variant is an invalid ID.
 */
import { ExceptionFilter } from "@sps/shared-backend-api";
import { App } from "../../app";
import { Configuration } from "../../configuration";
import type { Service } from "../../service";
import { Controller } from "./index";

it("reads a catalog by store UUID and rejects primary as a store ID", async () => {
  const storeId = "6e48540e-e84b-4841-bd4b-2d459f8e4b70";
  const catalog = { storeId, products: [] };
  const products = jest.fn().mockResolvedValue(catalog);
  const controller = new Controller({ products } as unknown as Service);
  const app = new App(new ExceptionFilter(), controller, new Configuration());
  app.useRoutes();

  const invalid = await app.hono.request("/primary/products");
  expect(invalid.status).toBe(400);
  expect(products).not.toHaveBeenCalled();

  const response = await app.hono.request(`/${storeId}/products`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: catalog });
  expect(products).toHaveBeenCalledWith(storeId);
});

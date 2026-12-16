/**
 * Given a signed wallet link sent to an identity route.
 * When the active Subject is checked against the route's uuid.
 * Then only the current owner can submit the signed text for verification.
 */
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { RequestSubjectIdOwner } from "@sps/rbac/models/subject/backend/app/middlewares";
import { Handler } from "./create";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "test-secret",
  RBAC_SECRET_KEY: "test-operator",
}));

it("requires the current owner's access token even with an operator header", async () => {
  const id = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
  const token = await signJwt(
    { subjectId: id, type: "access", lifetimeInSeconds: 600 },
    "test-secret",
  );
  const link = jest.fn().mockResolvedValue({ id });
  const handler = new Handler({ ethereumVirtualMachine: { link } } as any);
  const app = new Hono();
  const guard = new RequestSubjectIdOwner().init({
    requireJwt: true,
    activeSubjectId: async () => id,
  });
  app.post("/:uuid/identities", guard, (c, next) => handler.execute(c, next));
  const data = {
    provider: "ethereum-virtual-machine",
    message: "signed text",
    signature: "0xsigned",
  };
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  const headers = { Authorization: `Bearer ${token}` };
  const operator = await app.request(`/${id}/identities`, {
    method: "POST",
    headers: { "X-RBAC-SECRET-KEY": "test-operator" },
    body,
  });
  expect(operator.ok).toBe(false);
  const other = await app.request("/other/identities", {
    method: "POST",
    headers,
    body,
  });
  expect(other.ok).toBe(false);
  expect(link).not.toHaveBeenCalled();
  const response = await app.request(`/${id}/identities`, {
    method: "POST",
    headers,
    body,
  });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ data: { id } });
  expect(link).toHaveBeenCalledWith(id, data);
});

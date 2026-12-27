import { Hono } from "hono";
import type { Service } from "../../../../service";
import { Handler } from "./index";

const id = "b61d691e-78ff-491c-8a17-80da98a22dfa";

it("retains the internal failure for diagnostics while returning the public error message", async () => {
  const internal = new Error("Unreachable wallet service");
  const handler = new Handler({
    walletAccounts: {
      read: async () => {
        throw internal;
      },
    },
  } as unknown as Service);
  const app = new Hono();
  let original: unknown;
  app.onError((error, context) => {
    original = error.cause;
    return context.text(error.message, 500);
  });
  app.get("/:id/billing-module/accounts", (context) =>
    handler.execute(context),
  );
  const result = await app.request("/" + id + "/billing-module/accounts");
  expect(original).toBe(internal);
  expect(await result.text()).toBe("Wallet operation unavailable");
});

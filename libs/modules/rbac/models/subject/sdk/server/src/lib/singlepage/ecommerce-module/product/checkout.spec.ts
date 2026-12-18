import { action } from "./checkout";

it.each(["route", "payload"] as const)(
  "transports the caller's purchase ID unchanged with the product ID supplied in the %s",
  async (productIdSource) => {
    const data = {
      provider: "dummy",
      requestId: "confirmed:one",
      ...(productIdSource === "payload" ? { productId: "product" } : {}),
    };
    const result = { billingModule: { invoices: [{ id: "invoice" }] } };
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ data: result }));

    try {
      await expect(
        action({
          id: "subject",
          host: "https://api.example.test",
          ...(productIdSource === "route" ? { productId: "product" } : {}),
          data,
        }),
      ).resolves.toEqual(result);

      expect(fetch).toHaveBeenCalledWith(
        "https://api.example.test/api/rbac/subjects/subject/ecommerce-module/products/product/checkout?",
        expect.objectContaining({ method: "POST", body: expect.any(FormData) }),
      );
      const body = fetch.mock.calls[0][1]?.body as FormData;
      expect(JSON.parse(String(body.get("data")))).toEqual(data);
    } finally {
      fetch.mockRestore();
    }
  },
);

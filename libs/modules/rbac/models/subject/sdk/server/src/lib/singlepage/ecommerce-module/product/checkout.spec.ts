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

      expect(fetch).toHaveBeenCalledTimes(1);
      const [input, options] = fetch.mock.calls[0];
      const request = new Request(input, options);
      const url = new URL(request.url);
      expect(url.origin).toBe("https://api.example.test");
      expect(url.pathname).toBe(
        "/api/rbac/subjects/subject/ecommerce-module/products/product/checkout",
      );
      expect(url.search).toBe("");
      expect(request.method).toBe("POST");
      const body = await request.formData();
      expect(JSON.parse(String(body.get("data")))).toEqual(data);
    } finally {
      fetch.mockRestore();
    }
  },
);

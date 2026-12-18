import { Service } from ".";
import { DeliveryDeferredError } from "@sps/backend-utils";

const mockEval = jest.fn();
jest.mock("@sps/providers-kv", () => ({
  Provider: function () {
    return {
      eval: mockEval,
      get: async () =>
        JSON.stringify({
          version: "test",
          rate: 10,
          remaining: 10,
          resetAt: Date.now() + 60000,
        }),
    };
  },
}));

describe("SES message headers", () => {
  it.each(["to", "from", "subject"])(
    "rejects header injection through %s before delivery",
    async (field) => {
      const send = jest.fn();
      const service = Object.assign(Object.create(Service.prototype), {
        client: { send },
      }) as Service;
      await expect(
        service.sendEmail({
          to: "recipient@example.invalid",
          from: "sender@example.invalid",
          subject: "Summary",
          html: "<p>Summary</p>",
          [field]: "value\r\nBcc: other@example.invalid",
        }),
      ).rejects.toThrow("Validation error. Email headers");
      expect(send).not.toHaveBeenCalled();
    },
  );
});

it("keeps an explicit SES throttle retryable when writing the cooldown fails", async () => {
  mockEval
    .mockResolvedValueOnce(0)
    .mockRejectedValueOnce(new Error("Redis down"));
  const throttle = Object.assign(new Error("Daily message quota exceeded"), {
    name: "Throttling",
  });
  const send = jest.fn().mockRejectedValueOnce(throttle);
  const service = Object.assign(Object.create(Service.prototype), {
    client: { send },
  }) as Service;
  const deliver = jest.fn(
    async (dispatch: () => Promise<{ MessageId?: string }>) => {
      const result = dispatch();
      await expect(result).rejects.toBeInstanceOf(DeliveryDeferredError);
      return result;
    },
  );

  await expect(
    service.sendEmail({
      to: "recipient@example.invalid",
      from: "sender@example.invalid",
      subject: "Summary",
      html: "<p>Summary</p>",
      deliver,
    }),
  ).rejects.toMatchObject({ retryAt: expect.any(Number) });
  expect(send).toHaveBeenCalledTimes(1);
});

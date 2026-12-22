import { Service, type ISendBoundedNotification } from ".";

describe("bounded delivery with a project template", () => {
  it("delivers a component-driven template without content under the same budget", async () => {
    const notification = {
      findById: jest
        .fn()
        .mockResolvedValue({ data: { attempts: 1 }, status: "error" }),
      updateDelivery: jest.fn(),
      provider: jest.fn().mockResolvedValue({ status: "sent" }),
    };
    const delivery = new Service(notification as any);
    jest.spyOn(delivery as any, "linkTopic").mockResolvedValue(undefined);
    jest.spyOn(delivery as any, "linkTemplate").mockResolvedValue(undefined);
    const props: ISendBoundedNotification = {
      key: "summary",
      recipientKey: "subject",
      method: "email",
      receiver: "admin@example.invalid",
      topicId: "topic",
      template: {
        id: "template",
        slug: "security-summary-email",
        adminTitle: "Test",
        createdAt: new Date(),
        updatedAt: new Date(),
        variant: "project-security-email",
        title: "Security",
        content: null,
      },
      data: { counts: { failed: 3 } },
      expiresAt: Date.now() + 60000,
    };
    const result = await delivery.execute(props);
    expect(result.status).toBe("sent");
    expect(notification.updateDelivery).toHaveBeenCalledWith({
      id: result.id,
      data: expect.objectContaining({
        data: { counts: { failed: 3 }, attempts: 2 },
      }),
    });
    expect(notification.provider).toHaveBeenCalledWith(
      expect.objectContaining({
        template: props.template,
        singleMessage: true,
        timeoutMs: 5000,
      }),
    );

    notification.findById.mockResolvedValue({
      data: { attempts: 3 },
      status: "error",
    });
    const exhausted = await delivery.execute(props);
    expect(exhausted.status).toBe("error");
    expect(notification.provider).toHaveBeenCalledTimes(1);
  });
});

it("keeps a failed Topic link retryable and never sends an unlinked notification", async () => {
  const notification = {
    findById: jest.fn().mockResolvedValue(null),
    createDelivery: jest.fn(),
    updateDelivery: jest.fn(),
    provider: jest.fn().mockResolvedValue({ status: "sent" }),
  };
  const delivery = new Service(notification as any);
  const linkTopic = jest
    .spyOn(delivery as any, "linkTopic")
    .mockRejectedValueOnce(new Error("temporary relation failure"))
    .mockResolvedValue(undefined);
  const linkTemplate = jest
    .spyOn(delivery as any, "linkTemplate")
    .mockResolvedValue(undefined);
  const props: ISendBoundedNotification = {
    key: "summary",
    recipientKey: "subject",
    method: "email",
    receiver: "admin@example.invalid",
    topicId: "topic",
    template: {
      id: "template",
      variant: "content-email",
      title: "Security",
      content: "Summary",
    } as any,
    data: {},
    expiresAt: Date.now() + 60000,
  };
  const failed = await delivery.execute(props);
  expect(failed.status).toBe("error");
  expect(notification.provider).not.toHaveBeenCalled();
  expect(linkTemplate).not.toHaveBeenCalled();
  expect(notification.updateDelivery).toHaveBeenCalledWith({
    id: failed.id,
    data: { status: "error" },
  });
  notification.findById.mockResolvedValue({
    status: "error",
    data: { attempts: 1 },
  });
  const retried = await delivery.execute(props);
  expect(retried.id).toBe(failed.id);
  expect(retried.status).toBe("sent");
  expect(linkTopic).toHaveBeenCalledTimes(2);
  expect(notification.provider).toHaveBeenCalledTimes(1);
  notification.findById.mockResolvedValue({
    status: "sent",
    data: { attempts: 2 },
  });
  await delivery.execute(props);
  expect(notification.provider).toHaveBeenCalledTimes(1);
});

it.each(["response lost", "HTTP 401"])(
  "checks the provider outcome before retrying or falling back after %s",
  async (failure) => {
    let saved: { status: string; data?: Record<string, unknown> } | undefined;
    const error = new Error(failure);
    if (failure === "HTTP 401") {
      Object.assign(error, { $metadata: { httpStatusCode: 401 } });
    }
    const send = jest
      .fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ MessageId: "confirmed" });
    const notification = {
      findById: jest.fn(async () => saved),
      createDelivery: jest.fn(async (data) => {
        saved = data;
        return saved;
      }),
      updateDelivery: jest.fn(async ({ data }) => {
        saved = { ...saved, ...data };
        return saved;
      }),
      provider: jest.fn(async ({ delivery }) => {
        await delivery.email(async () => {
          expect(saved?.status).toBe("sending");
          return send();
        });
        saved = { ...saved, status: "sent" };
        return saved;
      }),
    };
    const delivery = new Service(notification as never);
    jest.spyOn(delivery as any, "linkTopic").mockResolvedValue(undefined);
    jest.spyOn(delivery as any, "linkTemplate").mockResolvedValue(undefined);
    const input: ISendBoundedNotification = {
      key: "summary",
      recipientKey: "subject",
      method: "email",
      receiver: "admin@example.invalid",
      topicId: "topic",
      template: {
        id: "email",
        variant: "content-email",
        title: "Security",
      } as any,
      data: {},
      expiresAt: Date.now() + 60000,
    };

    const first = await delivery.execute(input);
    if (failure === "HTTP 401") {
      expect(first.status).toBe("error");
      await expect(delivery.execute(input)).resolves.toEqual({
        id: first.id,
        status: "sent",
      });
      expect(send).toHaveBeenCalledTimes(2);
    } else {
      expect(first.status).toBe("requires_reconciliation");
      await expect(delivery.execute(input)).resolves.toEqual(first);
      await expect(
        delivery.execute({ ...input, method: "telegram" }),
      ).resolves.toEqual(first);
      expect(send).toHaveBeenCalledTimes(1);
    }
  },
);

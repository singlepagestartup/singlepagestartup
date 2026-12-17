/**
 * BDD Suite: authenticated CRM form submissions.
 *
 * Given: a subject can submit a CRM form with two linked steps.
 * When: the subject submits, retries or sends invalid values.
 * Then: the service saves valid values once and reports the notification outcome.
 */
import { randomUUID } from "node:crypto";
import { createRequestSubmissionFixture } from "./request.fixture";

const mockNotify = jest.fn();
const fixture = () => createRequestSubmissionFixture(mockNotify);

beforeEach(() => {
  jest.clearAllMocks();
  mockNotify.mockResolvedValue({
    notificationService: {
      notifications: [{ id: "delivered", status: "sent" }],
    },
  });
});

it("persists two Steps with server metadata, then sends their complete notification payload", async () => {
  const { service, props, repository } = fixture();
  const result = await service.execute(props);
  expect(result.submissionResult).toMatchObject({
    saved: true,
    notificationStatus: "sent",
    replayed: false,
  });
  expect(repository.submit).toHaveBeenCalledTimes(1);
  const savedForm = repository.submit.mock.calls[0][0].payload.form;
  expect(savedForm.steps).toHaveLength(2);
  expect(savedForm.steps[0].inputs[0]).toMatchObject({
    title: { en: "Live text label" },
    string: "User text",
  });
  expect(savedForm.steps[0].inputs[1].option.title.en).toBe(
    "Live chosen option",
  );
  expect(savedForm.steps[1].inputs[0].string).toBe("Second step notes");
  expect(savedForm.steps[1].inputs[1].number).toBe(42);
  expect(
    mockNotify.mock.calls[0][0].data.notification.notification.data.crm.form,
  ).toEqual(savedForm);
  expect(repository.submit.mock.invocationCallOrder[0]).toBeLessThan(
    mockNotify.mock.invocationCallOrder[0],
  );
});

it.each(["step", "input", "option", "missing", "type", "duplicate"])(
  "rejects %s violations before Request creation or notifications",
  async (kind) => {
    const { service, props, repository } = fixture();
    const data = props.data as any;
    if (kind === "step") data.steps[0].id = randomUUID();
    if (kind === "input") data.steps[0].inputs[0].id = randomUUID();
    if (kind === "option") data.steps[0].inputs[1].option = randomUUID();
    if (kind === "missing") data.steps.pop();
    if (kind === "type")
      data.steps[0].inputs[0] = { id: data.steps[0].inputs[0].id, number: 1 };
    if (kind === "duplicate")
      data.steps[0].inputs.push(data.steps[0].inputs[0]);
    await expect(service.execute(props)).rejects.toThrow("Validation error");
    expect(repository.submit).not.toHaveBeenCalled();
    expect(mockNotify).not.toHaveBeenCalled();
  },
);

it("ignores client labels and uses only the linked Option's stored metadata", async () => {
  const { service, props, repository } = fixture();
  const selectedInput = props.data.steps[0].inputs[1];
  if (!("option" in selectedInput)) {
    throw new Error("Test setup error. Expected an option input.");
  }
  (props.data as any).steps[0].inputs[0].title = { en: "FORGED LABEL" };
  (props.data as any).steps[0].inputs[1].option = {
    id: selectedInput.option,
    title: { en: "FORGED OPTION" },
  };
  await service.execute(props);
  expect(JSON.stringify(repository.submit.mock.calls[0][0])).not.toContain(
    "FORGED",
  );
});

it("preflights notification configuration before writing anything", async () => {
  const { service, props, deps, repository } = fixture();
  deps.modules.notification.template.find.mockResolvedValue([]);
  await expect(service.execute(props)).rejects.toThrow("templates not found");
  expect(repository.submit).not.toHaveBeenCalled();
});

it("rolls back a submission when scheduling fails and reuses the submission ID on retry", async () => {
  const { service, props, repository } = fixture();
  mockNotify.mockRejectedValueOnce(new Error("Could not insert job"));
  await expect(service.execute(props)).rejects.toThrow("Could not insert job");
  const result = await service.execute(props);
  expect(result.submissionResult.replayed).toBe(false);
  expect(mockNotify.mock.calls[1][0].data.eventKey).toBe(
    `crm:form-request:${result.submissionResult.requestId}`,
  );
  expect(repository.setSubmissionNotificationStatus).toHaveBeenCalledTimes(1);
});

it("reports saved state after delivery failure and replays without another Request or notification", async () => {
  const { service, props, repository } = fixture();
  mockNotify.mockResolvedValueOnce({
    notificationService: { notifications: [{ status: "failed" }] },
  });
  const first = await service.execute(props);
  expect(first.submissionResult).toMatchObject({
    saved: true,
    notificationStatus: "failed",
  });
  const second = await service.execute(props);
  expect(second.submissionResult).toMatchObject({
    saved: true,
    notificationStatus: "failed",
    replayed: true,
    requestId: first.submissionResult.requestId,
  });
  expect(repository.submit).toHaveBeenCalledTimes(1);
  expect(mockNotify).toHaveBeenCalledTimes(1);
  props.data.steps[0].inputs[0].string = "Different value";
  await expect(service.execute(props)).rejects.toThrow("different values");
});

it("returns the committed queued receipt if notification-status persistence fails", async () => {
  const { service, props, repository } = fixture();
  repository.setSubmissionNotificationStatus.mockRejectedValueOnce(
    new Error("DB unavailable after delivery"),
  );
  const first = await service.execute(props);
  expect(first.submissionResult).toMatchObject({
    saved: true,
    notificationStatus: "queued",
  });
  expect((await service.execute(props)).submissionResult.requestId).toBe(
    first.submissionResult.requestId,
  );
  expect(mockNotify).toHaveBeenCalledTimes(1);
});

it("accepts a supplied false boolean as a typed required value", async () => {
  const { service, props, input, repository } = fixture();
  input[3].variant = "boolean-default";
  Object.assign(input[3], { type: "boolean", isRequired: true });
  (props.data.steps[1].inputs as any[])[1] = {
    id: input[3].id,
    boolean: false,
  };
  await service.execute(props);
  expect(
    repository.submit.mock.calls[0][0].payload.form.steps[1].inputs[1].boolean,
  ).toBe(false);
});

it("lets concurrent identical submissions share one Request and one notification attempt", async () => {
  const { service, props, repository } = fixture();
  const [first, second] = await Promise.all([
    service.execute(props),
    service.execute(props),
  ]);
  expect(first.submissionResult.requestId).toBe(
    second.submissionResult.requestId,
  );
  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(repository.setSubmissionNotificationStatus).toHaveBeenCalledTimes(1);
});

it.each([
  [["sent"], "sent"],
  [["error"], "failed"],
  [["failed"], "failed"],
  [["new"], "queued"],
  [[undefined], "queued"],
  [["sent", "new"], "queued"],
  [["sent", "error"], "failed"],
  [["new", "error"], "failed"],
  [[], "failed"],
] as const)(
  "uses returned Notification statuses %j for the saved receipt %s",
  async (statuses, expected) => {
    const { service, props, repository } = fixture();
    mockNotify.mockResolvedValue({
      notificationService: {
        notifications: statuses.map((status, index) => ({
          id: `delivery-${index}`,
          status,
        })),
      },
    });
    const result = await service.execute(props);
    expect(result.submissionResult).toMatchObject({
      saved: true,
      notificationStatus: expected,
    });
    expect(repository.setSubmissionNotificationStatus).toHaveBeenCalledWith(
      expect.objectContaining({ status: expected }),
    );
  },
);

it.each([
  [["error", "new"], "failed"],
  [["new", "error"], "failed"],
  [["new", "sent"], "queued"],
  [["sent", "new"], "queued"],
] as const)(
  "preserves mixed delivery priority across recipient calls %j",
  async (statuses, expected) => {
    const { service, props, deps } = fixture();
    deps.module.subjectsToRoles.find.mockResolvedValue([
      { subjectId: "admin-first" },
      { subjectId: "admin-second" },
    ]);
    for (const status of statuses)
      mockNotify.mockResolvedValueOnce({
        notificationService: {
          notifications: [{ id: `delivery-${status}`, status }],
        },
      });
    const result = await service.execute(props);
    expect(mockNotify).toHaveBeenCalledTimes(2);
    expect(result.submissionResult).toMatchObject({
      saved: true,
      notificationStatus: expected,
    });
  },
);

import { Hono } from "hono";
import { Handler } from "./change-email";

const mockRequest = jest.fn();

jest.mock(
  "../../../service/startup/authentication/email-and-password/change-email",
  () => ({
    Service: class {
      request = mockRequest;
    },
  }),
);

function requestCode(data: unknown) {
  const app = new Hono();
  const handler = new Handler({} as Handler["service"]);
  app.post("/:id/identities/:identityId/email-change/code", (c) =>
    handler.execute(c, "request"),
  );
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  return app.request("/owner/identities/identity/email-change/code", {
    method: "POST",
    body,
  });
}

beforeEach(() => {
  mockRequest.mockReset().mockResolvedValue({ challengeId: "challenge" });
});

it.each([
  {},
  { language: "ru" },
  {
    email: "new@example.com",
    verificationId: "dad11a17-6251-464f-913e-c7d7856f6b6b",
    language: "pt-BR",
  },
])(
  "forwards the email challenge request to the service with %o",
  async (data) => {
    expect((await requestCode(data)).status).toBe(200);
    expect(mockRequest).toHaveBeenCalledWith({
      subjectId: "owner",
      identityId: "identity",
      data,
    });
  },
);

it.each(["x".repeat(36), 42])(
  "rejects an invalid language %o before sending mail",
  async (language) => {
    expect((await requestCode({ language })).status).toBe(400);
    expect(mockRequest).not.toHaveBeenCalled();
  },
);

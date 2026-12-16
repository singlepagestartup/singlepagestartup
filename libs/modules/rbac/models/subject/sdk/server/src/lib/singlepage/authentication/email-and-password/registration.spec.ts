/**
 * BDD Suite: Registration in the server SDK.
 * Given: the inherited SDK or a Startup override.
 * When: the caller requests a code and submits proof.
 * Then: the SDK preserves the two-step contract and reports delivery errors.
 */
import { api as parent } from "../../index";
import { api as inherited } from "../../../startup";
import type { ICodeProps } from "./registration";

const host = "https://api.example.test";
const login = "reader@example.test";
const route =
  host + "/api/rbac/subjects/authentication/email-and-password/registration";
afterEach(() => jest.restoreAllMocks());

it("lets Startup wrap code delivery while inheriting confirmation and its existing session result", async () => {
  const challenge = {
    challengeId: "e0914a0d-f4bf-4cfd-b762-8251b8c2c1ca",
    expiresInSeconds: 600,
    retryAfterSeconds: 60,
  };
  const session = { jwt: "signed-access", refresh: "signed-refresh" };
  const request = jest
    .spyOn(global, "fetch")
    .mockResolvedValueOnce(Response.json({ data: challenge }, { status: 202 }))
    .mockResolvedValueOnce(Response.json({ data: session }, { status: 201 }));
  const project = {
    ...inherited,
    authenticationEmailAndPasswordRegistrationCode: (props: ICodeProps) =>
      parent.authenticationEmailAndPasswordRegistrationCode({
        ...props,
        params: { language: "ru" },
      }),
  };
  const options = { headers: { Authorization: "Bearer visitor" } };
  const result = await project.authenticationEmailAndPasswordRegistrationCode({
    host,
    options,
    data: { login, language: "ru-RU" },
  });
  expect(result).toEqual(challenge);
  expect(request.mock.calls[0][0]).toBe(route + "/code?language=ru");
  expect(
    JSON.parse(
      String((request.mock.calls[0][1]?.body as FormData).get("data")),
    ),
  ).toEqual({ login, language: "ru-RU" });
  const data = {
    login,
    password: "account-password",
    code: "015299",
    challengeId: result.challengeId,
  };
  await expect(
    project.authenticationEmailAndPasswordRegistration({ host, options, data }),
  ).resolves.toEqual(session);
  expect(
    JSON.parse(
      String((request.mock.calls[1][1]?.body as FormData).get("data")),
    ),
  ).toEqual(data);
  for (const [, init] of request.mock.calls) {
    expect(init).toMatchObject({
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: options.headers,
    });
  }
});

it("propagates delivery limits without falling back to one-step registration", async () => {
  const request = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(
      Response.json(
        { status: 429, error: "Wait for the next send" },
        { status: 429, headers: { "Retry-After": "37" } },
      ),
    );
  await expect(
    inherited.authenticationEmailAndPasswordRegistrationCode({
      host,
      data: { login },
    }),
  ).rejects.toMatchObject({ status: 429, retryAfterSeconds: 37 });
  expect(request).toHaveBeenCalledTimes(1);
});

it("stops at a missing challenge route on an older API", async () => {
  const request = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(
      Response.json({ status: 404, error: "Not found" }, { status: 404 }),
    );
  await expect(
    inherited.authenticationEmailAndPasswordRegistrationCode({
      host,
      data: { login },
    }),
  ).rejects.toMatchObject({ status: 404 });
  expect(request).toHaveBeenCalledTimes(1);
});

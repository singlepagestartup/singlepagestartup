/**
 * BDD Suite: Registration and existing accounts in PostgreSQL.
 * Given: a visitor or an existing account owner.
 * When: registration or linking consumes a mailbox challenge.
 * Then: only the intended Subject can gain the new login method.
 */
import { purgeFixture } from "../../../../../../../../../../../../../../../tools/testing/purge-fixture";
import { randomUUID } from "node:crypto";
import { createAppAssembly } from "@sps/shared-backend-api";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  bootstrap,
  createService,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER, prepareFormDataToSend } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Service as Registration } from "../../../../startup/authentication/email-and-password/registration";
import type { ICodeRequest } from "../registration";
import { Service as ChangeEmail } from "../../../../startup/authentication/email-and-password/change-email";
import { Service as GoogleAccount } from "../../../../startup/authentication/oauth/google-account";
import { Service } from "../../../../startup/authentication/email-and-password/registration-code";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-registration-key",
  RBAC_RATE_LIMIT_ENABLED: false,
}));

const assembly = createAppAssembly();
const subject = createService(assembly);
const { identity, subjectsToIdentities, subjectsToRoles } = subject.module;
const registration = new Registration(subject);
const google = new GoogleAccount(subject);
const action = subject.module.action;
const service = new Service(subject);
const written = new Set<string>();

beforeEach(() => {
  const create = action.create.bind(action);
  jest.spyOn(action, "create").mockImplementation(async (props) => {
    const result = await create(props);
    written.add(result.id);
    return result;
  });
});

afterEach(async () => {
  jest.restoreAllMocks();
  for (const id of written) {
    await purgeFixture(action.repository, id);
  }
  written.clear();
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("accepts one simultaneous send and one simultaneous verification for a guest", async () => {
  const mail = jest
    .spyOn(subject.modules.notification.notification, "sendVerificationCode")
    .mockResolvedValue({ sent: true });

  const login = `${randomUUID()}@example.com`;
  const requests = await Promise.allSettled([
    service.request({ data: { login } }),
    service.request({ data: { login: login.toUpperCase() } }),
  ]);
  const accepted = requests.find((result) => result.status === "fulfilled");
  const limited = requests.find((result) => result.status === "rejected");
  expect(accepted).toBeDefined();
  expect(limited?.reason).toMatchObject({ status: 429 });
  expect(mail).toHaveBeenCalledTimes(1);
  const challengeId = accepted!.value.challengeId;
  const [{ code }] = mail.mock.calls[0];

  const verification = { data: { login, challengeId, code } };
  const verified = await Promise.allSettled([
    service.verify(verification),
    service.verify(verification),
  ]);
  expect(
    verified.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  const consumed = await action.findById({ id: challengeId });
  expect(consumed?.consumedAt).toBeInstanceOf(Date);
  expect(consumed?.payload).not.toHaveProperty("codeHash");
  expect(consumed?.payload).not.toHaveProperty("contextHash");
});

it("returns only challenge metadata over HTTP and enforces the resend delay", async () => {
  const { app } = await bootstrap(assembly);
  const mail = jest
    .spyOn(subject.modules.notification.notification, "sendVerificationCode")
    .mockResolvedValue({ sent: true });
  const login = randomUUID() + "@example.test";
  const request = () =>
    app.hono.request("/authentication/email-and-password/registration/code", {
      method: "POST",
      body: prepareFormDataToSend({ data: { login, language: "ru" } }),
    });
  const first = await request();
  expect(first.status).toBe(202);
  expect(first.headers.get("cache-control")).toContain("no-store");
  expect(await first.json()).toEqual({
    data: {
      challengeId: expect.any(String),
      expiresInSeconds: 600,
      retryAfterSeconds: expect.any(Number),
    },
  });
  const second = await request();
  expect(second.status).toBe(429);
  expect(Number(second.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(mail).toHaveBeenCalledTimes(1);
  expect(mail.mock.calls[0][0]).toMatchObject({
    language: "ru",
    purpose: "registration",
  });
  expect(await identity.emailIdentities({ email: login })).toHaveLength(0);
});

async function withVisitor(run: (id: string, email: string) => Promise<void>) {
  const email = randomUUID() + "@example.test";
  const { id } = await subject.create({ data: { variant: "default" } });
  try {
    await run(id, email);
  } finally {
    await purgeFixture(subject.repository, id);
    for (const row of await identity.emailIdentities({ email })) {
      await purgeFixture(identity.repository, row.id);
    }
  }
}

function signup(subjectId: string, login: string): ICodeRequest {
  return { subjectId, roles: [], data: { login, purpose: "registration" } };
}

async function requestCode(context: ICodeRequest) {
  const mail = jest
    .spyOn(subject.modules.notification.notification, "sendVerificationCode")
    .mockResolvedValue({ sent: true });
  const { challengeId } = await registration.request(context);
  const { code } = mail.mock.calls.at(-1)![0];
  return { challengeId, code };
}

function completeRegistration(
  context: ICodeRequest,
  proof: Awaited<ReturnType<typeof requestCode>>,
) {
  return registration.register({
    ...context,
    data: { ...context.data, ...proof, password: randomUUID() },
  });
}

it("rolls back Identity and the visitor's account link if assigning roles fails, keeping the code spent", async () => {
  await withVisitor(async (subjectId, email) => {
    const request = signup(subjectId, email);
    const proof = await requestCode(request);
    jest
      .spyOn(subject.module.role, "find")
      .mockRejectedValueOnce(new Error("role assignment failed"));
    await expect(completeRegistration(request, proof)).rejects.toThrow(
      "role assignment failed",
    );
    expect(await identity.emailIdentities({ email })).toHaveLength(0);
    expect(
      await subject.module.subjectsToBillingModuleWallets.accessible(subjectId),
    ).toHaveLength(0);
    expect(await subject.authenticationMe({ subjectId })).toMatchObject({
      authenticated: false,
    });
    await expect(completeRegistration(request, proof)).rejects.toThrow(
      "Invalid or expired",
    );
  });
});

it("keeps verification across email case changes but clears it when the Google account changes", async () => {
  const email = randomUUID() + "@example.test";
  const account = randomUUID();
  const { id } = await identity.createGoogleIdentity({
    account,
    email,
    emailVerified: true,
  });
  try {
    const original = await identity.emailIdentityEvidence({ id });
    expect(original?.emailVerifiedAt).toBeInstanceOf(Date);
    await identity.update({ id, data: { email: email.toUpperCase() } });
    expect(
      (await identity.emailIdentityEvidence({ id }))?.emailVerifiedAt,
    ).toEqual(original?.emailVerifiedAt);

    const replacement = randomUUID();
    await identity.update({ id, data: { account: replacement } });
    await expect(
      identity.updateGoogleSignInIdentity({
        id,
        account,
        email,
        emailVerified: true,
      }),
    ).rejects.toThrow("Google account changed");
    expect(await identity.emailIdentityEvidence({ id })).toMatchObject({
      account: replacement,
      emailVerifiedAt: null,
    });
  } finally {
    await purgeFixture(identity.repository, id);
  }
});

it("keeps a verified guest separate from an existing Google owner and does not transfer the code", async () => {
  await withVisitor(async (visitorId, email) => {
    const owner = await subject.create({ data: { variant: "default" } });
    try {
      const googleId = await identity.createGoogleIdentity({
        account: randomUUID(),
        email,
        emailVerified: true,
      });
      await subjectsToIdentities.create({
        data: { subjectId: owner.id, identityId: googleId.id },
      });
      const guest = signup(visitorId, email);
      const proof = await requestCode(guest);
      await expect(
        completeRegistration(
          {
            ...guest,
            subjectId: owner.id,
            data: { ...guest.data, purpose: "add-password" },
          },
          proof,
        ),
      ).rejects.toThrow("Invalid or expired");
      await expect(completeRegistration(guest, proof)).rejects.toThrow(
        "Sign in with Google",
      );
      expect(
        await subject.authenticationMe({ subjectId: visitorId }),
      ).toMatchObject({ authenticated: false });
      expect(await identity.emailIdentities({ email })).toHaveLength(1);
      expect(
        (await action.findById({ id: proof.challengeId }))?.consumedAt,
      ).toBeInstanceOf(Date);
    } finally {
      await purgeFixture(subject.repository, owner.id);
    }
  });
});

it("keeps an existing password and owner when a visitor confirms the same email", async () => {
  await withVisitor(async (visitorId, email) => {
    const owner = await subject.create({ data: { variant: "default" } });
    try {
      const secret = randomUUID();
      const credentials = await identity.preparePasswordRegistration({
        password: secret,
      });
      const original =
        await identity.repository.insertIdentityWithEmailEvidence({
          provider: "email_and_password",
          email,
          password: credentials.passwordHash,
          salt: credentials.salt,
          emailVerifiedAt: null,
        });
      await subjectsToIdentities.create({
        data: { subjectId: owner.id, identityId: original.id },
      });

      const request = signup(visitorId, email);
      const proof = await requestCode(request);
      await expect(completeRegistration(request, proof)).rejects.toThrow(
        "Identity already exists",
      );

      const signedIn = await identity.emailAndPassowrd({
        data: { type: "authentication", login: email, password: secret },
      });
      expect(signedIn.id).toBe(original.id);
      expect(await identity.emailIdentities({ email })).toEqual([
        expect.objectContaining({ id: original.id, emailVerifiedAt: null }),
      ]);
      const owners = await subjectsToIdentities.find({
        params: {
          filters: {
            and: [{ column: "identityId", method: "eq", value: original.id }],
          },
        },
      });
      expect(owners.map((link) => link.subjectId)).toEqual([owner.id]);
    } finally {
      await purgeFixture(subject.repository, owner.id);
    }
  });
});

it("adds a password to the owner of the Google sub without granting roles or accepting a guest claim", async () => {
  await withVisitor(async (subjectId, email) => {
    const account = randomUUID();
    const initial = await identity.createGoogleIdentity({
      account,
      email,
      emailVerified: false,
    });
    await subjectsToIdentities.create({
      data: { subjectId, identityId: initial.id },
    });
    const roles = () =>
      subjectsToRoles.find({
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subjectId }],
          },
        },
      });
    const before = await roles();
    await expect(
      google.resolve(
        { providerAccountId: account, email, emailVerified: false },
        { flow: "signin" },
      ),
    ).resolves.toEqual({ subjectId });
    expect(
      (await identity.emailIdentityEvidence({ id: initial.id }))
        ?.emailVerifiedAt,
    ).toBeNull();
    const request: ICodeRequest = {
      subjectId,
      data: { login: email, purpose: "add-password" },
      roles: [],
    };
    await expect(
      registration.request({ ...request, subjectId: randomUUID() }),
    ).rejects.toThrow("Authorization");
    const proof = await requestCode(request);
    expect(await completeRegistration(request, proof)).toBe(subjectId);
    const credentials = await identity.emailIdentities({ email });
    expect(credentials).toHaveLength(2);
    expect(
      credentials.every((row) => row.emailVerifiedAt instanceof Date),
    ).toBe(true);
    expect(await roles()).toEqual(before);
    const returning = await google.resolve(
      { providerAccountId: account, email, emailVerified: false },
      { flow: "signin" },
    );
    expect(returning).toEqual({ subjectId });
    await expect(
      google.resolve(
        { providerAccountId: randomUUID(), email, emailVerified: true },
        { flow: "signin" },
      ),
    ).resolves.toEqual({ error: "oauth_existing_account" });
    expect(
      (await identity.emailIdentityEvidence({ id: initial.id }))?.account,
    ).toBe(account);
  });
});

it("links a matching Google sub only with a fresh current-address proof for that password owner", async () => {
  await withVisitor(async (subjectId, email) => {
    const secret = randomUUID();
    const credentials = await identity.preparePasswordRegistration({
      password: secret,
    });
    const password = await identity.repository.insertIdentityWithEmailEvidence({
      provider: "email_and_password",
      email: email.toUpperCase(),
      password: credentials.passwordHash,
      salt: credentials.salt,
      emailVerifiedAt: null,
    });
    const login = await identity.emailAndPassowrd({
      data: { type: "authentication", login: email, password: secret },
    });
    expect(login.id).toBe(password.id);
    expect(
      (await identity.emailIdentityEvidence({ id: password.id }))
        ?.emailVerifiedAt,
    ).toBeNull();
    await subjectsToIdentities.create({
      data: { subjectId, identityId: password.id },
    });
    const profile = {
      providerAccountId: randomUUID(),
      email,
      emailVerified: false,
    };
    await expect(google.resolve(profile, { flow: "signin" })).resolves.toEqual({
      error: "oauth_existing_account",
    });
    const change = new ChangeEmail(subject);
    const mail = jest
      .spyOn(subject.modules.notification.notification, "sendVerificationCode")
      .mockResolvedValue({ sent: true });
    const owner = { subjectId, identityId: password.id };
    const { challengeId } = await change.request({ ...owner, data: {} });
    const proof = await change.verify({
      ...owner,
      data: { challengeId, code: mail.mock.calls[0][0].code },
    });
    if (proof.stage !== "current-verified")
      throw new Error("Missing current-address proof");
    expect(
      (await identity.emailIdentityEvidence({ id: password.id }))
        ?.emailVerifiedAt,
    ).toBeInstanceOf(Date);
    const now = Math.floor(Date.now() / 1000);
    const linkProof = {
      identityId: password.id,
      verificationId: proof.verificationId,
      issuedAt: now,
      expiresAt: now + 60,
    };
    const request = {
      flow: "link" as const,
      sourceSubjectId: subjectId,
      linkProof,
    };
    await expect(
      google.resolve({ ...profile, email: "other-" + email }, request),
    ).resolves.toEqual({ error: "oauth_link_requires_verification" });
    await expect(
      google.resolve(profile, {
        ...request,
        linkProof: { ...linkProof, expiresAt: now - 1 },
      }),
    ).resolves.toEqual({ error: "oauth_link_requires_verification" });
    expect(await google.resolve(profile, request)).toEqual({ subjectId });
    expect(
      (await action.findById({ id: proof.verificationId }))?.consumedAt,
    ).toBeInstanceOf(Date);
    expect(await google.resolve(profile, { flow: "signin" })).toEqual({
      subjectId,
    });
    expect(
      await google.resolve(profile, {
        ...request,
        sourceSubjectId: randomUUID(),
      }),
    ).toEqual({ error: "oauth_identity_already_linked" });
  });
});

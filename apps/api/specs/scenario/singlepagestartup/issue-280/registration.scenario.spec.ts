/**
 * BDD Suite: Password registration and recovery after a profile failure.
 * Given: a visitor with a session or an operator creating an account.
 * When: the address is confirmed by code or by a verified operator.
 * Then: only the intended Subject can sign in and recover its profile.
 */
import { randomUUID } from "node:crypto";
import { createAppAssembly, ExceptionFilter } from "@sps/shared-backend-api";
import { App } from "@sps/rbac/backend/app/api/src/lib/app";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER, prepareFormDataToSend } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { registerLocalAccount } from "../../test-utils/registration";
import { getApiUrl, getRequiredEnv } from "../issue-152/test-utils/env";

const host = getApiUrl();
const assembly = createAppAssembly();
const subject = createService(assembly);
new App(new ExceptionFilter(), assembly).configureRecordAccess();
const { role, identity } = subject.module;
const by = (column: string, value: string) => ({
  params: { filters: { and: [{ column, method: "eq" as const, value }] } },
});

async function cleanup(id: string, login: string) {
  const { permission, rolesToPermissions } = role.module;
  for (const slug of ["subject-" + id, "subject-" + id + "-profiles-owner"]) {
    for (const grant of await role.find(by("slug", slug))) {
      const links = await rolesToPermissions.find(by("roleId", grant.id));
      await role.delete({ id: grant.id });
      for (const { permissionId } of links) {
        const row = await permission.findById({ id: permissionId });
        if (
          row?.path.includes(id) &&
          !(await rolesToPermissions.find(by("permissionId", permissionId)))
            .length
        ) {
          await permission.delete({ id: permissionId });
        }
      }
    }
  }
  const { profile } = subject.modules.social;
  for (const row of await profile.find(by("slug", "subject-" + id))) {
    await profile.delete({ id: row.id });
  }
  await subject.delete({ id });
  for (const row of await identity.find(by("email", login))) {
    await identity.delete({ id: row.id });
  }
}

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

beforeAll(() => {
  if (!["127.0.0.1", "localhost"].includes(new URL(host).hostname)) {
    throw new Error("Run registration scenarios on a local API");
  }
});

it("accepts operator confirmation only with a valid key and grants no administrator rights on registration", async () => {
  const data = {
    login: "issue-387-" + randomUUID() + "@example.test",
    password: randomUUID(),
  };
  const path =
    host + "/api/rbac/subjects/authentication/email-and-password/registration";
  const register = (key?: string) =>
    fetch(path, {
      method: "POST",
      headers: key ? { "X-RBAC-SECRET-KEY": key } : {},
      body: prepareFormDataToSend({ data }),
    });
  const key = getRequiredEnv("RBAC_SECRET_KEY");
  try {
    expect((await register()).status).toBe(400);
    expect((await register(randomUUID())).status).toBe(400);
    expect(await identity.emailIdentities({ email: data.login })).toHaveLength(
      0,
    );

    const response = await register(key);
    expect(response.status).toBe(201);
    const { data: session } = await response.json();
    const me = await rbacModuleSubjectApi.authenticationMe({
      host,
      options: { headers: { Authorization: "Bearer " + session.jwt } },
    });
    if (!me?.authenticated) {
      throw new Error("Expected an authenticated account");
    }
    const [admin] = await role.find(by("slug", "admin"));
    const grants = await subject.module.subjectsToRoles.find(
      by("subjectId", me.id),
    );
    expect(grants.some((grant) => grant.roleId === admin.id)).toBe(false);
    expect((await register(key)).status).toBe(409);
    expect(await identity.emailIdentities({ email: data.login })).toHaveLength(
      1,
    );
  } finally {
    for (const row of await identity.find(by("email", data.login))) {
      const links = await subject.module.subjectsToIdentities.find(
        by("identityId", row.id),
      );
      for (const link of links) {
        await cleanup(link.subjectId, data.login);
      }
    }
  }
});

it("refuses a legacy registration before promoting the verified visitor once", async () => {
  const data = {
    login: "issue-280-" + randomUUID() + "@example.test",
    password: randomUUID() + "2x!",
  };
  const { jwt } = await rbacModuleSubjectApi.authenticationInit({ host });
  const me = (token: string) =>
    rbacModuleSubjectApi.authenticationMe({
      host,
      options: { headers: { Authorization: "Bearer " + token } },
    });
  const visitor = await me(jwt);
  if (!visitor || visitor.authenticated)
    throw new Error("Expected a new visitor");
  const { id } = visitor;
  try {
    const path =
      host +
      "/api/rbac/subjects/authentication/email-and-password/registration";
    const legacy = await fetch(path, {
      method: "POST",
      headers: { Authorization: "Bearer " + jwt },
      body: prepareFormDataToSend({ data }),
    });
    expect(legacy.status).toBe(400);
    const invalid = await fetch(path + "/code", {
      method: "POST",
      body: prepareFormDataToSend({ data: { login: "invalid" } }),
    });
    expect(invalid.status).toBe(400);
    expect(await me(jwt)).toMatchObject({ id, authenticated: false });
    expect(await identity.find(by("email", data.login))).toHaveLength(0);
    const result = await registerLocalAccount({
      host,
      data,
      guest: { id, jwt },
    });
    expect(await me(result.jwt)).toMatchObject({ id, authenticated: true });
    const returning =
      await rbacModuleSubjectApi.authenticationEmailAndPasswordAuthentication({
        host,
        data,
      });
    expect(await me(returning.jwt)).toMatchObject({ id, authenticated: true });
    const rows = await identity.emailIdentities({ email: data.login });
    expect(rows).toHaveLength(1);
    expect(rows[0].emailVerifiedAt).toBeInstanceOf(Date);
    expect(
      await subject.modules.social.profile.find(by("slug", "subject-" + id)),
    ).toHaveLength(1);
  } finally {
    await cleanup(id, data.login);
  }
});

it("recovers the same account on password sign-in when personal profile creation failed after verification", async () => {
  const data = {
    login: "issue-280-" + randomUUID() + "@example.test",
    password: randomUUID() + "3a!",
  };
  const owner = await subject.create({ data: { variant: "default" } });
  const subjectId = owner.id;
  const send = jest
    .spyOn(subject.modules.notification.notification, "sendVerificationCode")
    .mockResolvedValue({ sent: true });
  const profile = jest
    .spyOn(subject, "socialModuleProfileOwnershipEnsure")
    .mockRejectedValueOnce(new Error("Profile unavailable"));
  let actionId: string | undefined;
  try {
    const { challengeId } =
      await subject.authenticationEmailAndPasswordRegistrationCode({
        subjectId,
        roles: [],
        data: { login: data.login },
      });
    actionId = challengeId;
    await expect(
      subject.authenticationLoginAndPassowrd({
        type: "registration",
        subjectId,
        roles: [],
        data: { ...data, challengeId, code: send.mock.calls[0][0].code },
      }),
    ).rejects.toThrow("Profile unavailable");
    const profiles = () =>
      subject.modules.social.profile.find(by("slug", "subject-" + subjectId));
    expect(await profiles()).toHaveLength(0);
    const { jwt } =
      await rbacModuleSubjectApi.authenticationEmailAndPasswordAuthentication({
        host,
        data,
      });
    expect(
      await rbacModuleSubjectApi.authenticationMe({
        host,
        options: { headers: { Authorization: "Bearer " + jwt } },
      }),
    ).toMatchObject({ id: subjectId, authenticated: true });
    expect(await profiles()).toHaveLength(1);
    expect(await identity.emailIdentities({ email: data.login })).toHaveLength(
      1,
    );
  } finally {
    send.mockRestore();
    profile.mockRestore();
    if (actionId) await subject.module.action.delete({ id: actionId });
    await cleanup(subjectId, data.login);
  }
});

/**
 * BDD Scenario: Create the first administrator on a fresh SPS installation.
 * Given: migrations and seed have run, with no Subjects, Identities or administrators.
 * When: the operator runs create_rbac_subject.sh twice without a terminal, Host or SES.
 * Then: the same password signs in to one Subject with one login, profile and admin grant.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const registration =
  "/api/rbac/subjects/authentication/email-and-password/registration";

function by(column: string, value: string) {
  return {
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  };
}

function localApi(requests: string[]) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request, listener) {
      const path = new URL(request.url).pathname;
      if (path.startsWith(registration)) {
        requests.push(path);
      }
      const { app } = await import("../../apps/api/app");
      return app.fetch(request, { server: listener });
    },
  });
}

// Only the CLI reads this temporary .env. The API uses the connected local database.
function bootstrapCommand(directory: string, host: string, login: string) {
  const apiDir = join(directory, "apps/api");
  const script = "apps/api/create_rbac_subject.sh";

  mkdirSync(apiDir, { recursive: true });
  symlinkSync(resolve(script), join(directory, script));
  symlinkSync(resolve("tools"), join(directory, "tools"));
  return async function runCommand(secret: string, pass: string) {
    writeFileSync(
      join(apiDir, ".env"),
      [
        `API_SERVICE_URL=${host}`,
        `RBAC_SECRET_KEY=${secret}`,
        `RBAC_SUBJECT_IDENTITY_EMAIL=${login}`,
        `RBAC_SUBJECT_IDENTITY_PASSWORD=${pass}`,
      ].join("\n") + "\n",
      { mode: 0o600 },
    );
    const child = Bun.spawn(["./" + script], {
      cwd: directory,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      env: { PATH: process.env.PATH, CURL_MAX_TIME: "10" },
    });
    const [status, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    const output = stdout + stderr;
    if (
      [secret, pass].some((value) => output.includes(value)) ||
      /eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(output)
    ) {
      throw new Error("Bootstrap output exposed a credential");
    }
    return { status, stdout, stderr };
  };
}

function configureLocalServices(host: string) {
  // Configure the SDK and the actual API before either module loads its environment.
  const unavailable = "http://127.0.0.1:1";
  const overrides = {
    API_SERVICE_URL: host,
    NEXT_PUBLIC_API_SERVICE_URL: host,
    NEXT_PUBLIC_HOST_SERVICE_URL: unavailable,
    HOST_SERVICE_URL: unavailable,
    AWS_EC2_METADATA_DISABLED: "true",
    AWS_ENDPOINT_URL_SES: unavailable,
    AWS_SES_FROM_EMAIL: undefined,
  };
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

type SubjectService = ReturnType<
  typeof import("@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap").configureSubjectRecordAccess
>;

async function checkAccount(
  subjects: SubjectService,
  adminId: string,
  login: string,
) {
  const {
    identity,
    subjectsToIdentities,
    subjectsToRoles,
    subjectsToSocialModuleProfiles,
  } = subjects.module;
  const users = await subjects.find({});
  const logins = await identity.find({});
  expect(users).toHaveLength(1);
  expect(logins).toHaveLength(1);
  const subjectId = users[0].id;
  const credential = logins[0];
  expect(credential).toMatchObject({
    email: login,
    provider: "email_and_password",
  });
  const evidence = await identity.emailIdentityEvidence({
    id: credential.id,
  });
  expect(evidence?.emailVerifiedAt).toBeInstanceOf(Date);
  expect(evidence?.emailVerifiedAt).toEqual(credential.createdAt);
  const links = await subjectsToIdentities.find({});
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject({ subjectId, identityId: credential.id });
  const assigned = await subjectsToRoles.find(by("roleId", adminId));
  expect(assigned).toHaveLength(1);
  expect(assigned[0].subjectId).toBe(subjectId);
  const profiles = await subjectsToSocialModuleProfiles.find(
    by("subjectId", subjectId),
  );
  expect(profiles).toHaveLength(1);
  const profileId = profiles[0].socialModuleProfileId;
  const profile = await subjects.modules.social.profile.findById({
    id: profileId,
  });
  expect(profile?.slug).toBe("subject-" + subjectId);

  return {
    subjectId,
    identityId: credential.id,
    createdAt: credential.createdAt,
    linkId: links[0].id,
    profileId,
    grantId: assigned[0].id,
  };
}

async function checkSignIn(
  host: string,
  subjectId: string,
  login: string,
  password: string,
) {
  const { api: rbacModuleSubjectApi } =
    await import("@sps/rbac/models/subject/sdk/server");
  const { jwt } =
    await rbacModuleSubjectApi.authenticationEmailAndPasswordAuthentication({
      host,
      data: { login, password },
    });
  const me = await rbacModuleSubjectApi.authenticationMe({
    host,
    options: { headers: { Authorization: "Bearer " + jwt } },
  });
  expect(me).toMatchObject({ id: subjectId, authenticated: true });
}

async function cleanBootstrapAccount(subjects: SubjectService, login: string) {
  const { cleanAccount } = await import("./browser-cleanup");
  const { identity, subjectsToIdentities } = subjects.module;
  for (const row of await identity.find(by("email", login))) {
    const links = await subjectsToIdentities.find(by("identityId", row.id));
    for (const link of links) {
      await cleanAccount(subjects, {
        id: link.subjectId,
        identityId: row.id,
      });
    }
    if (!links.length) {
      await identity.delete({ id: row.id });
    }
  }
}

test("a fresh installation gets exactly one working administrator from the bootstrap command", async () => {
  const local = ["127.0.0.1", "localhost"];
  if (
    !local.includes(process.env.DATABASE_HOST ?? "") ||
    process.env.KV_PROVIDER !== "redis" ||
    !local.includes(process.env.KV_HOST ?? "localhost") ||
    !process.env.RBAC_SECRET_KEY
  ) {
    throw new Error(
      "Use a fresh local apps/api/.env with PostgreSQL and Redis",
    );
  }

  const requests: string[] = [];
  const login = `first-admin-${randomUUID()}@example.test`;
  const password = randomUUID();
  const key = process.env.RBAC_SECRET_KEY;
  const directory = mkdtempSync(join(tmpdir(), "sps-first-admin-"));
  const server = localApi(requests);
  const host = server.url.origin;
  const restore = configureLocalServices(host);
  try {
    const run = bootstrapCommand(directory, host, login);
    const { assertApplicationDatabaseRole, getDrizzle } =
      await import("@sps/shared-backend-database-config");
    await assertApplicationDatabaseRole();
    const db = getDrizzle({});
    const { Table: Identity } =
      await import("@sps/rbac/models/identity/backend/repository/database");
    const { Table: Subject } =
      await import("@sps/rbac/models/subject/backend/repository/database");
    if ((await db.$count(Subject)) || (await db.$count(Identity))) {
      throw new Error(
        "Expected a newly seeded database without Subjects or Identities. No account was changed.",
      );
    }

    const { consistencyMiddleware } = await import("../../apps/api/app");
    const { createAppAssembly, withConsistencyTransaction } =
      await import("@sps/shared-backend-api");
    const { configureSubjectRecordAccess } =
      await import("@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap");
    const subjects = configureSubjectRecordAccess(createAppAssembly());
    const { role, subjectsToRoles, action } = subjects.module;
    const admins = await role.find(by("slug", "admin"));
    expect(admins).toHaveLength(1);
    const grants = () => subjectsToRoles.find(by("roleId", admins[0].id));
    expect(await grants()).toHaveLength(0);

    const challenges = () =>
      action.find(by("payload->>type", "password-registration-code"));
    const before = (await challenges()).map(({ id }) => id);
    const stop = await consistencyMiddleware.start();
    try {
      expect((await run(randomUUID(), password)).status).not.toBe(0);
      expect(await db.$count(Subject)).toBe(0);
      expect(await db.$count(Identity)).toBe(0);

      const first = await run(key, password);
      expect(first.status, first.stderr).toBe(0);
      const account = await checkAccount(subjects, admins[0].id, login);
      const message = `OK: ${login} has admin role on subject ${account.subjectId}`;
      expect(first.stdout).toContain(message);
      await checkSignIn(host, account.subjectId, login, password);

      expect((await run(key, randomUUID())).status).not.toBe(0);
      const second = await run(key, password);
      expect(second.status, second.stderr).toBe(0);
      expect(second.stdout).toContain(message);
      expect(await checkAccount(subjects, admins[0].id, login)).toEqual(
        account,
      );
      expect(requests).toEqual([registration]);
      expect((await challenges()).map(({ id }) => id)).toEqual(before);
    } finally {
      stop();
      await withConsistencyTransaction(db, () =>
        cleanBootstrapAccount(subjects, login),
      );
      expect(await db.$count(Subject)).toBe(0);
      expect(await db.$count(Identity)).toBe(0);
      expect(await grants()).toHaveLength(0);
    }
  } finally {
    restore();
    await server.stop(true);
    rmSync(directory, { recursive: true, force: true });
  }
}, 90000);

/**
 * BDD Scenario: Create the first administrator on a fresh SPS installation.
 * Given: migrations and seed have run, with no Subjects, Identities or installation marker.
 * When: the operator runs create_rbac_subject.sh before starting the API, then signs in and changes the password.
 * Then: one administrator exists, and later invocations preserve the owner's credentials and revocations.
 */
import { expect, test } from "bun:test";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { and, eq, isNull, sql } from "drizzle-orm";

interface ICredentials {
  login: string;
  password: string;
}

interface IOwnedAccount {
  subjectId: string;
  identityId: string;
}

type SubjectService = ReturnType<
  typeof import("@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap").configureSubjectRecordAccess
>;

const connectionKeys = [
  "DATABASE_HOST",
  "DATABASE_PORT",
  "DATABASE_NAME",
  "POSTGRES_DATABASE",
  "DATABASE_USERNAME",
  "DATABASE_PASSWORD",
  "DATABASE_NO_SSL",
  "KV_PROVIDER",
  "KV_HOST",
  "KV_PORT",
  "KV_USERNAME",
  "KV_PASSWORD",
  "KV_SSL",
  "KV_COMMAND_TIMEOUT_MS",
  "KV_CONNECT_TIMEOUT_MS",
  "KV_MAX_RETRIES_PER_REQUEST",
  "KV_ENABLE_OFFLINE_QUEUE",
  "KV_ENABLE_AUTO_PIPELINING",
];

function by(column: string, value: string) {
  return {
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  };
}

function dotenvValue(value: string) {
  // Use a literal dotenv delimiter, so the shell cannot interpret the password.
  const delimiter = ["'", '"', "`"].find(
    (candidate) => !value.includes(candidate),
  );
  if (!delimiter || /[\r\n]/.test(value)) {
    throw new Error(
      "The test environment contains an unsupported dotenv value",
    );
  }
  return `${delimiter}${value}${delimiter}`;
}

async function runBootstrap(directory: string, credentials: ICredentials) {
  const invocation = join(directory, randomUUID());
  const apiDir = join(invocation, "apps/api");
  const script = "apps/api/create_rbac_subject.sh";
  const envFile = join(apiDir, ".env");
  const connection = connectionKeys.flatMap((name) => {
    const value = process.env[name];
    return value === undefined ? [] : [`${name}=${dotenvValue(value)}`];
  });
  const contents =
    [
      ...connection,
      `RBAC_SUBJECT_IDENTITY_EMAIL=${credentials.login}`,
      `RBAC_SUBJECT_IDENTITY_PASSWORD=${credentials.password}`,
    ].join("\n") + "\n";

  mkdirSync(apiDir, { recursive: true });
  symlinkSync(resolve(script), join(invocation, script));
  writeFileSync(envFile, contents, { mode: 0o600 });
  const child = Bun.spawn(["./" + script], {
    cwd: invocation,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    // The command must get its configuration from this file, not the owner's env.
    env: { PATH: process.env.PATH },
  });
  const [status, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  const output = stdout + stderr;
  const privateValues = [
    credentials.login,
    credentials.password,
    process.env.DATABASE_PASSWORD,
    process.env.KV_PASSWORD,
  ];
  if (
    privateValues.some((value) => value && output.includes(value)) ||
    /eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(output)
  ) {
    throw new Error("Bootstrap output exposed a credential");
  }
  expect(readFileSync(envFile, "utf8") === contents).toBe(true);
  expect(statSync(envFile).mode & 0o777).toBe(0o600);
  return { status, stdout: stdout.trim(), stderr };
}

async function freePort(): Promise<number> {
  const listener = createServer();
  return new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      listener.close((error) => {
        if (error || !address || typeof address === "string") {
          reject(
            error ?? new Error("Could not reserve a port for the test API"),
          );
        } else {
          resolve(address.port);
        }
      });
    });
  });
}

function configureLocalServices(host: string) {
  // Set the SDK origin before importing any application or repository module.
  // There is no HTTP listener at this origin until the bootstrap has succeeded.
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
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}

async function checkAccount(
  subjects: SubjectService,
  adminId: string,
  credentials: ICredentials,
) {
  const {
    identity,
    role,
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
    email: credentials.login,
    provider: "email_and_password",
  });
  const evidence = await identity.emailIdentityEvidence({ id: credential.id });
  expect(evidence?.emailVerifiedAt).toBeInstanceOf(Date);
  expect(evidence?.emailVerifiedAt?.toISOString()).toBe(
    credential.createdAt.toISOString(),
  );
  const storedPassword = await identity.repository.findInboundCredential({
    provider: "email_and_password",
    field: "id",
    value: credential.id,
  });
  if (!storedPassword?.password || !storedPassword.salt) {
    throw new Error("Missing stored password hash or salt");
  }
  expect(storedPassword.password !== credentials.password).toBe(true);
  expect(
    await bcrypt.compare(credentials.password, storedPassword.password),
  ).toBe(true);

  const links = await subjectsToIdentities.find({});
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject({ subjectId, identityId: credential.id });
  const assigned = await subjectsToRoles.find(by("roleId", adminId));
  expect(assigned).toHaveLength(1);
  expect(assigned[0].subjectId).toBe(subjectId);
  const roles = await subjectsToRoles.find(by("subjectId", subjectId));
  const registrationRoles = await role.find(
    by("availableOnRegistration", "true"),
  );
  for (const registrationRole of registrationRoles) {
    expect(
      roles.filter(({ roleId }) => roleId === registrationRole.id),
    ).toHaveLength(1);
  }

  const profiles = await subjectsToSocialModuleProfiles.find(
    by("subjectId", subjectId),
  );
  expect(profiles).toHaveLength(1);
  const profileId = profiles[0].socialModuleProfileId;
  const profile = await subjects.modules.social.profile.findById({
    id: profileId,
  });
  expect(profile?.slug).toBe("subject-" + subjectId);
  expect(profiles[0].variant).toBe("default");
  const ownerRoles = await role.find(
    by("slug", `subject-${subjectId}-profiles-owner`),
  );
  expect(ownerRoles).toHaveLength(1);
  expect(
    roles.filter(({ roleId }) => roleId === ownerRoles[0].id),
  ).toHaveLength(1);
  const permissionGrants = await role.module.rolesToPermissions.find(
    by("roleId", ownerRoles[0].id),
  );
  const permissions = await role.module.permission.find(
    by(
      "path",
      `/api/rbac/subjects/${subjectId}/social-module/profiles/${profileId}`,
    ),
  );
  expect(
    permissions.some(
      (permission) =>
        permission.method === "PATCH" &&
        permissionGrants.some(
          ({ permissionId }) => permissionId === permission.id,
        ),
    ),
  ).toBe(true);

  return {
    subjectId,
    identityId: credential.id,
    createdAt: credential.createdAt,
    emailVerifiedAt: evidence?.emailVerifiedAt,
    linkId: links[0].id,
    profileId,
    grantId: assigned[0].id,
    roleLinkIds: roles.map(({ id }) => id).sort(),
    permissionIds: permissionGrants
      .map(({ permissionId }) => permissionId)
      .sort(),
  };
}

async function signIn(
  host: string,
  subjectId: string,
  credentials: ICredentials,
) {
  const { api: rbacModuleSubjectApi } =
    await import("@sps/rbac/models/subject/sdk/server");
  const { jwt } =
    await rbacModuleSubjectApi.authenticationEmailAndPasswordAuthentication({
      host,
      data: credentials,
    });
  const me = await rbacModuleSubjectApi.authenticationMe({
    host,
    options: { headers: { Authorization: "Bearer " + jwt } },
  });
  expect(me).toMatchObject({ id: subjectId, authenticated: true });
  return jwt;
}

async function knownAccounts(
  subjects: SubjectService,
  emails: string[],
): Promise<IOwnedAccount[]> {
  const { identity, subjectsToIdentities } = subjects.module;
  const accounts: IOwnedAccount[] = [];
  for (const email of emails) {
    for (const row of await identity.find(by("email", email))) {
      const links = await subjectsToIdentities.find(by("identityId", row.id));
      if (row.provider !== "email_and_password" || links.length !== 1) {
        throw new Error(
          "Cannot establish the owner of the test Identity for cleanup",
        );
      }
      accounts.push({ subjectId: links[0].subjectId, identityId: row.id });
    }
  }
  return accounts;
}

function newCredentials(): ICredentials {
  return {
    login: `first-admin-${randomUUID()}@example.test`,
    password: `Fixture-${randomUUID()}` + ' #$SPS_TEST=!"`',
  };
}

test("the first administrator is created once and can sign in without restoring revoked access", async () => {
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

  const credentials = newCredentials();
  const alternative = newCredentials();
  const emails = [credentials.login, alternative.login];
  const port = await freePort();
  const directory = mkdtempSync(join(tmpdir(), "sps-first-admin-"));
  const host = `http://127.0.0.1:${port}`;
  const restore = configureLocalServices(host);
  let server: Bun.Server<undefined> | undefined;
  let stop: (() => void) | undefined;
  let closeDatabase: (() => Promise<void>) | undefined;
  try {
    const {
      assertApplicationDatabaseRole,
      getDrizzle,
      getPostgresClient,
      resetPostgresClient,
    } = await import("@sps/shared-backend-database-config");
    const client = getPostgresClient();
    closeDatabase = async () => {
      await client.end({ timeout: 1 });
      await resetPostgresClient();
    };
    await assertApplicationDatabaseRole();
    const db = getDrizzle({});
    const { Table: Identity } =
      await import("@sps/rbac/models/identity/backend/repository/database");
    const { Table: Subject } =
      await import("@sps/rbac/models/subject/backend/repository/database");
    const { Table: Action } =
      await import("@sps/rbac/models/action/backend/repository/database");
    const { firstAdministratorOperationId, firstAdministratorOperationType } =
      await import("@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/first-administrator");
    if (
      (await db.$count(Subject)) ||
      (await db.$count(Identity)) ||
      (await db.$count(Action, eq(Action.id, firstAdministratorOperationId)))
    ) {
      throw new Error(
        "Expected a newly seeded database without accounts or an installation marker. No account was changed.",
      );
    }

    const {
      consistencyContext,
      createAppAssembly,
      withConsistencyTransaction,
    } = await import("@sps/shared-backend-api");
    const { configureSubjectRecordAccess } =
      await import("@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap");
    const { cleanAccount } = await import("./browser-cleanup");
    const subjects = configureSubjectRecordAccess(createAppAssembly());
    const { role, subjectsToRoles, action } = subjects.module;
    const admins = await role.find(by("slug", "admin"));
    expect(admins).toHaveLength(1);
    const grants = () => subjectsToRoles.find(by("roleId", admins[0].id));
    expect(await grants()).toHaveLength(0);
    const marker = () =>
      action.findOperation({
        id: firstAdministratorOperationId,
        type: firstAdministratorOperationType,
      });
    const markers = () =>
      action.findOperations({ type: firstAdministratorOperationType });
    expect(await markers()).toHaveLength(0);
    const challenges = () =>
      action.find(by("payload->>type", "password-registration-code"));
    const before = (await challenges()).map(({ id }) => id).sort();
    let ownedMarker = false;
    const ownedAccounts: IOwnedAccount[] = [];
    try {
      for (const invalid of [
        { ...credentials, password: "" },
        { ...credentials, login: "" },
        { ...credentials, login: "admin@example.com" },
      ]) {
        const rejected = await runBootstrap(directory, invalid);
        expect(rejected.status).not.toBe(0);
      }
      expect(await db.$count(Subject)).toBe(0);
      expect(await db.$count(Identity)).toBe(0);
      expect(await marker()).toBeUndefined();

      const { checkInstallationRollback } =
        await import("./first-administrator-rollback");
      await checkInstallationRollback(subjects, {
        email: credentials.login,
        password: credentials.password,
      });

      // The independent CLI processes contend both for the same address and for a different one.
      const candidates = [credentials, credentials, alternative];
      const attempts = await Promise.allSettled(
        candidates.map((candidate) => runBootstrap(directory, candidate)),
      );
      const results = attempts.map((attempt) => {
        if (attempt.status === "rejected") {
          throw attempt.reason;
        }
        return attempt.value;
      });
      for (const result of results) {
        expect(result.status, result.stderr).toBe(0);
      }
      expect(results.map(({ stdout }) => stdout).sort()).toEqual([
        "already-initialized",
        "already-initialized",
        "created",
      ]);
      const owner =
        candidates[results.findIndex(({ stdout }) => stdout === "created")];
      const other =
        owner.login === credentials.login ? alternative : credentials;
      const account = await checkAccount(subjects, admins[0].id, owner);
      ownedAccounts.push(account);
      const initialMarker = await marker();
      expect(initialMarker).toMatchObject({
        id: firstAdministratorOperationId,
        variant: "operation",
        expiresAt: null,
        payload: { type: firstAdministratorOperationType },
      });
      expect(initialMarker?.payload).toEqual({
        type: firstAdministratorOperationType,
      });
      ownedMarker = true;
      expect(await markers()).toHaveLength(1);
      expect((await challenges()).map(({ id }) => id).sort()).toEqual(before);

      // Only now start the real HTTP app and verify the owner can use it.
      const { app, consistencyMiddleware } = await import("../../apps/api/app");
      stop = await consistencyMiddleware.start();
      server = Bun.serve({
        hostname: "127.0.0.1",
        port,
        fetch: (request, listener) => app.fetch(request, { server: listener }),
      });
      const jwt = await signIn(host, account.subjectId, owner);
      const { api: rbacModuleRoleApi } =
        await import("@sps/rbac/models/role/sdk/server");
      expect(
        await rbacModuleRoleApi.findById({
          id: admins[0].id,
          options: { headers: { Authorization: "Bearer " + jwt } },
        }),
      ).toMatchObject({ id: admins[0].id, slug: "admin" });

      const { api: rbacModuleSubjectApi } =
        await import("@sps/rbac/models/subject/sdk/server");
      const changed = { ...owner, password: randomUUID() };
      await rbacModuleSubjectApi.identityUpdate({
        host,
        id: account.subjectId,
        identityId: account.identityId,
        options: { headers: { Authorization: "Bearer " + jwt } },
        data: { password: owner.password, newPassword: changed.password },
      });
      for (const candidate of [owner, changed, other]) {
        const repeat = await runBootstrap(directory, candidate);
        expect(repeat.status, repeat.stderr).toBe(0);
        expect(repeat.stdout).toBe("already-initialized");
      }
      await expect(
        rbacModuleSubjectApi.authenticationEmailAndPasswordAuthentication({
          host,
          data: owner,
        }),
      ).rejects.toThrow();
      await signIn(host, account.subjectId, changed);
      expect(await checkAccount(subjects, admins[0].id, changed)).toEqual(
        account,
      );
      expect(await marker()).toEqual(initialMarker);

      await subjectsToRoles.delete({ id: account.grantId });
      const afterRevocation = await runBootstrap(directory, owner);
      expect(afterRevocation.status, afterRevocation.stderr).toBe(0);
      expect(afterRevocation.stdout).toBe("already-initialized");
      expect(await grants()).toHaveLength(0);
      const revokedJwt = await signIn(host, account.subjectId, changed);
      await expect(
        rbacModuleRoleApi.findById({
          id: admins[0].id,
          options: { headers: { Authorization: "Bearer " + revokedJwt } },
        }),
      ).rejects.toThrow();
      expect(await marker()).toEqual(initialMarker);

      await withConsistencyTransaction(db, () =>
        cleanAccount(subjects, {
          id: account.subjectId,
          identityId: account.identityId,
        }),
      );
      const afterDeletion = await runBootstrap(directory, other);
      expect(afterDeletion.status, afterDeletion.stderr).toBe(0);
      expect(afterDeletion.stdout).toBe("already-initialized");
      expect(await db.$count(Subject)).toBe(0);
      expect(await db.$count(Identity)).toBe(0);
      expect(await grants()).toHaveLength(0);
      expect(await marker()).toEqual(initialMarker);
      expect((await challenges()).map(({ id }) => id).sort()).toEqual(before);
      for (const permissionId of account.permissionIds) {
        expect(
          await role.module.permission.findById({ id: permissionId }),
        ).toBeFalsy();
      }
    } finally {
      // Stop serving requests before removing the exact synthetic account and marker.
      await server?.stop(true);
      server = undefined;
      stop?.();
      stop = undefined;
      const observed = await knownAccounts(subjects, emails);
      const accounts = new Map(
        [...observed, ...ownedAccounts].map((account) => [
          account.identityId,
          account,
        ]),
      );
      const installations = await marker();
      if (installations && !ownedMarker && !observed.length) {
        throw new Error(
          "Cannot establish ownership of an unexpected installation marker for cleanup",
        );
      }
      await withConsistencyTransaction(db, async () => {
        for (const account of accounts.values()) {
          await cleanAccount(subjects, {
            id: account.subjectId,
            identityId: account.identityId,
          });
        }
        if (installations) {
          const transaction = consistencyContext.getStore()?.database;
          if (!transaction) {
            throw new Error("Marker cleanup requires a transaction");
          }
          const removed = await transaction
            .delete(Action)
            .where(
              and(
                eq(Action.id, firstAdministratorOperationId),
                eq(Action.variant, "operation"),
                isNull(Action.expiresAt),
                sql`${Action.payload} = ${JSON.stringify({ type: firstAdministratorOperationType })}::jsonb`,
              ),
            )
            .returning({ id: Action.id });
          expect(removed).toEqual([{ id: firstAdministratorOperationId }]);
        }
      });
      for (const account of accounts.values()) {
        expect(await subjects.findById({ id: account.subjectId })).toBeFalsy();
        expect(
          await subjects.module.identity.findById({ id: account.identityId }),
        ).toBeFalsy();
        expect(
          await subjects.modules.social.profile.find(
            by("slug", `subject-${account.subjectId}`),
          ),
        ).toHaveLength(0);
        expect(
          await role.find(by("slug", `subject-${account.subjectId}`)),
        ).toHaveLength(0);
        expect(
          await role.find(
            by("slug", `subject-${account.subjectId}-profiles-owner`),
          ),
        ).toHaveLength(0);
      }
      expect(await db.$count(Subject)).toBe(0);
      expect(await db.$count(Identity)).toBe(0);
      expect(await grants()).toHaveLength(0);
      expect(
        await db.$count(Action, eq(Action.id, firstAdministratorOperationId)),
      ).toBe(0);
      expect(await markers()).toHaveLength(0);
    }
  } finally {
    await server?.stop(true);
    stop?.();
    try {
      await closeDatabase?.();
    } finally {
      restore();
      rmSync(directory, { recursive: true, force: true });
    }
  }
}, 120000);

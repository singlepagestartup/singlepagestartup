/**
 * BDD Suite: Subject Identity password change refusals (#240).
 * Given: two Subjects with separate password Identities, an unlinked password
 * Identity, and an external sign-in method linked to the first Subject.
 * When: a caller submits a password change through the Subject's Identity route
 * with invalid ownership, credentials, or account patch data.
 * Then: the API refuses the request and all stored Identity records retain
 * their previous password hashes, salts, reset codes, and account data.
 *
 * The route table, JWT verification, Identity service and bcrypt are real.
 * The repositories are in memory, the signing secrets are synthetic, and
 * Redis is disabled for this in-process route test.
 */
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { signJwt, verifyJwt } from "@sps/backend-utils";
import {
  DefaultApp,
  type FindServiceProps,
  type IQueryBuilderFilter,
} from "@sps/shared-backend-api";
import { RBAC_JWT_SECRET, RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Service as IdentityService } from "@sps/rbac/models/identity/backend/app/api/src/lib/service";
import { Configuration as IdentityConfiguration } from "@sps/rbac/models/identity/backend/app/api/src/lib/configuration";
import {
  outputSchema,
  type ISelectSchema,
} from "@sps/rbac/models/identity/backend/repository/database";
import { Service as SubjectsToIdentitiesService } from "@sps/rbac/relations/subjects-to-identities/backend/app/api/src/lib/service";
import { Controller } from "../../..";

jest.mock("@sps/providers-kv", () => ({ Provider: jest.fn() }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "identity-password-test-secret",
  RBAC_SECRET_KEY: "identity-password-test-operator",
}));

const owner = randomUUID();
const otherSubject = randomUUID();
const ownedIdentity = randomUUID();
const otherIdentity = randomUUID();
const unlinkedIdentity = randomUUID();
const externalIdentity = randomUUID();

const passwordBody = {
  password: "current-test-password",
  newPassword: "replacement-test-password",
};

interface ILink {
  variant?: string;
  subjectId: string;
  identityId: string;
}

const links: ILink[] = [
  { subjectId: owner, identityId: ownedIdentity, variant: "default" },
  { subjectId: otherSubject, identityId: otherIdentity, variant: "default" },
  { subjectId: owner, identityId: externalIdentity, variant: "default" },
];

function matches<T extends object>(
  row: T,
  filters: IQueryBuilderFilter[] = [],
) {
  return filters.every(({ column, method, value }) => {
    if (method !== "eq") {
      throw new Error(`Unsupported fixture filter: ${method}`);
    }
    return row[column as keyof T] === value;
  });
}

async function fixture(ownership: ILink[]) {
  const salt = await bcrypt.genSalt(4);
  const password = await bcrypt.hash(passwordBody.password, salt);
  const createdAt = new Date("2026-01-01T00:00:00Z");
  const rows: ISelectSchema[] = [
    ownedIdentity,
    otherIdentity,
    unlinkedIdentity,
    externalIdentity,
  ].map((id) => ({
    id,
    email: `${id}@example.invalid`,
    usage: "inbound",
    variant: "default",
    provider: id === externalIdentity ? "oauth_google" : "email_and_password",
    account: id === externalIdentity ? "google-test-account" : null,
    password: id === externalIdentity ? null : password,
    salt: id === externalIdentity ? null : salt,
    code: id === externalIdentity ? null : `reset-${id}`,
    emailVerifiedAt: createdAt,
    createdAt,
    updatedAt: createdAt,
  }));

  const identityRepository = {
    configuration: new IdentityConfiguration(),
    async findFirstByField(field: keyof ISelectSchema, value: unknown) {
      const row = rows.find((row) => row[field] === value);
      return row && outputSchema.parse(row);
    },
    async findInboundCredential({
      provider,
      field,
      value,
    }: {
      provider: string;
      field: keyof ISelectSchema;
      value: string;
    }) {
      return structuredClone(
        rows.find((row) => row.provider === provider && row[field] === value),
      );
    },
    async consumeFirstByField(
      field: keyof ISelectSchema,
      value: unknown,
      data: Partial<ISelectSchema>,
      predicate?: { and: IQueryBuilderFilter[] },
    ) {
      const row = rows.find(
        (row) => row[field] === value && matches(row, predicate?.and),
      );
      if (!row) return;
      Object.assign(row, data, { updatedAt: new Date() });
      return outputSchema.parse(row);
    },
  };
  const service = {
    isAuthorizedService: {
      getSubjectId: async (token: string) =>
        (await verifyJwt(token, RBAC_JWT_SECRET!, { type: "access" }))
          .subject?.["id"],
    },
    module: {
      identity: new IdentityService(identityRepository as any),
      subjectsToIdentities: new SubjectsToIdentitiesService({
        find: async (props?: FindServiceProps) =>
          ownership.filter((link) =>
            matches(link, props?.params?.filters?.and),
          ),
      } as any),
    },
  };
  const app = new DefaultApp(
    {} as any,
    new Controller(service as any),
    {} as any,
  );
  app.useRoutes();

  return {
    app: app.hono,
    readIdentities: () => structuredClone(rows),
  };
}

interface IRefusal {
  name: string;
  status: number;
  message: string;
  tokenSubject?: string | null;
  identityId?: string;
  ownership?: ILink[];
  operator?: boolean;
  data?: Record<string, unknown>;
}

const refusals: IRefusal[] = [
  {
    name: "another Subject's valid access token",
    tokenSubject: otherSubject,
    status: 401,
    message: "Authentication error. Only profile owner can get access",
  },
  {
    name: "another Subject's Identity under the caller's own URL",
    identityId: otherIdentity,
    status: 404,
    message: "Not Found error. No subjects to identities found",
  },
  {
    name: "an unlinked Identity",
    identityId: unlinkedIdentity,
    status: 404,
    message: "Not Found error. No subjects to identities found",
  },
  {
    name: "an inactive link to the current Subject",
    ownership: [{ ...links[0], variant: "hidden" }],
    status: 404,
    message: "Not Found error. No subjects to identities found",
  },
  {
    name: "ambiguous ownership links",
    ownership: [...links, links[0]],
    status: 500,
    message: "Internal error. Multiple subjects to identities found",
  },
  {
    name: "an operator header with no user JWT",
    tokenSubject: null,
    operator: true,
    status: 400,
    message: "Validation error. No JWT token provided",
  },
  {
    name: "an incorrect current password",
    data: { ...passwordBody, password: "incorrect-test-password" },
    status: 400,
    message: "Validation error. Invalid credentials",
  },
  {
    name: "a provider patch alongside valid passwords",
    data: { ...passwordBody, provider: "admin" },
    status: 400,
    message: "Validation error. Only email or password may be updated",
  },
  {
    name: "an unknown patch field alongside valid passwords",
    data: { ...passwordBody, unexpectedField: "ignored-value" },
    status: 400,
    message: "Validation error. Only email or password may be updated",
  },
  {
    name: "an unverified replacement email",
    data: { email: "updated@example.invalid" },
    status: 400,
    message:
      "Validation error. Verify your current and new email before changing it.",
  },
  {
    name: "a replacement email alongside valid passwords",
    data: { ...passwordBody, email: "updated@example.invalid" },
    status: 400,
    message: "Validation error. Current and new passwords are required",
  },
  {
    name: "a missing current password",
    data: { newPassword: passwordBody.newPassword },
    status: 400,
    message: "Validation error. Current and new passwords are required",
  },
  {
    name: "a short replacement password",
    data: { ...passwordBody, newPassword: "short" },
    status: 400,
    message: "Validation error. Current and new passwords are required",
  },
  {
    name: "an externally managed Identity",
    identityId: externalIdentity,
    status: 400,
    message:
      "Validation error. This sign-in provider manages its own credentials",
  },
];

it.each(refusals)(
  "refuses $name without changing any Identity",
  async (refusal) => {
    const { app, readIdentities } = await fixture(refusal.ownership ?? links);
    const before = readIdentities();
    const headers: Record<string, string> = {};
    const tokenSubject =
      refusal.tokenSubject === undefined ? owner : refusal.tokenSubject;
    if (tokenSubject !== null) {
      const token = await signJwt(
        { subjectId: tokenSubject, type: "access", lifetimeInSeconds: 60 },
        RBAC_JWT_SECRET!,
      );
      headers.Authorization = `Bearer ${token}`;
    }
    if (refusal.operator) {
      headers["X-RBAC-SECRET-KEY"] = RBAC_SECRET_KEY!;
    }
    const body = new FormData();
    body.set("data", JSON.stringify(refusal.data ?? passwordBody));

    const response = await app.request(
      `/${owner}/identities/${refusal.identityId ?? ownedIdentity}`,
      {
        method: "PATCH",
        headers,
        body,
      },
    );

    const message = await response.text();
    expect(readIdentities()).toEqual(before);
    expect(response.status).toBe(refusal.status);
    expect(message).toBe(refusal.message);
  },
);

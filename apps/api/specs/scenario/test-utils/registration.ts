import { purgeFixture } from "../../../../../tools/testing/purge-fixture";
import { createAppAssembly, ExceptionFilter } from "@sps/shared-backend-api";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { App } from "@sps/rbac/backend/app/api/src/lib/app";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";

import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";

export type TScenarioSubjectService = ReturnType<typeof createService>;

/** Defer all connections until execution, including for Jest --collectTests. */
export function useScenarioSubject(
  ready: (service: TScenarioSubjectService) => void,
) {
  let database: ReturnType<typeof getPostgresClient> | undefined;
  let kv: KvProvider["client"] | undefined;

  beforeAll(() => {
    database = getPostgresClient();
    kv = new KvProvider({ type: KV_PROVIDER }).client;
    const assembly = createAppAssembly();
    const subject = createService(assembly);
    new App(new ExceptionFilter(), assembly).configureRecordAccess();
    ready(subject);
  });

  afterAll(async () => {
    try {
      await database?.end();
    } finally {
      if (kv?.client && "disconnect" in kv.client) kv.client.disconnect();
      if (database) await resetPostgresClient();
    }
  });
}

interface IRegistration {
  host: string;
  data: { login: string; password: string };
  guest?: { id: string; jwt: string };
}

/** Only the test process receives the message. The API still has to verify its code. */
export async function registerLocalAccount({
  host,
  data,
  guest,
}: IRegistration) {
  const url = new URL(host);
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    !data.login.endsWith("@example.test")
  ) {
    throw new Error("Use a local API and a test mailbox for account fixtures");
  }

  const assembly = createAppAssembly();
  const subject = createService(assembly);
  new App(new ExceptionFilter(), assembly).configureRecordAccess();
  let code: string | undefined;
  subject.modules.notification.notification.sendVerificationCode = async (
    message,
  ) => {
    if (message.email !== data.login) throw new Error("Unexpected destination");
    code = message.code;
    return { sent: true };
  };
  const { challengeId } =
    await subject.authenticationEmailAndPasswordRegistrationCode({
      data: { login: data.login },
      roles: [],
      subjectId: guest?.id,
    });
  try {
    if (!code) throw new Error("Registration email was not delivered");
    return await rbacModuleSubjectApi.authenticationEmailAndPasswordRegistration(
      {
        host,
        options: guest
          ? { headers: { Authorization: "Bearer " + guest.jwt } }
          : undefined,
        data: { ...data, code, challengeId },
      },
    );
  } finally {
    await purgeFixture(subject.module.action.repository, challengeId);
  }
}

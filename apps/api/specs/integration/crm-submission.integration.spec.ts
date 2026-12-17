/**
 * Given a form, a guest and an account with their own access tokens
 * When a visitor retries a submission or changes the claimed author
 * Then the JWT owner keeps one receipt and another visitor cannot replay it.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { bootstrap as bootstrapForm } from "@sps/crm/models/form/backend/app/api/src/lib/bootstrap";
import type { IRequestSubmission } from "@sps/crm/models/request/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  bootstrap,
  configureSubjectRecordAccess,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("accepts a guest JWT only for its own Subject and scopes CRM retries to that Subject", async () => {
  const rollback = new Error("Rollback CRM submission fixtures");
  const run = getDrizzle({}).transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      const assembly = createAppAssembly();
      configureSubjectRecordAccess(assembly);
      const { app, service: subject } = await bootstrap(assembly);
      const http = new Hono();
      http.route("/api/rbac/subjects", app.hono);
      http.route("/api/crm/forms", (await bootstrapForm(assembly)).app.hono);
      const crm = subject.modules.crm;
      const form = await crm.form.create({ data: { slug: randomUUID() } });
      const step = await crm.step.create({ data: {} });
      await crm.formsToSteps.create({
        data: { formId: form.id, stepId: step.id },
      });
      const visitor = async (email?: string) => {
        const { id } = await subject.create({ data: {} });
        if (email) {
          const identity = await subject.module.identity.create({
            data: { email },
          });
          await subject.module.subjectsToIdentities.create({
            data: { subjectId: id, identityId: identity.id },
          });
        }
        const jwt = await signJwt(
          { subjectId: id, type: "access", lifetimeInSeconds: 300 },
          RBAC_JWT_SECRET!,
        );
        return { id, jwt };
      };
      const first = await visitor();
      const other = await visitor(`${randomUUID()}@example.test`);
      const submissionId = randomUUID();
      const route = (id: string) =>
        `/api/rbac/subjects/${id}/crm-module/form/${form.id}/request`;
      const submit = (
        path: string,
        jwt?: string,
        steps: IRequestSubmission["steps"] = [{ id: step.id, inputs: [] }],
      ) => {
        const body = new FormData();
        body.set(
          "data",
          JSON.stringify({
            submissionId,
            subjectId: other.id,
            steps,
          }),
        );
        return http.request(path, {
          method: "POST",
          headers: jwt ? { Authorization: `Bearer ${jwt}` } : {},
          body,
        });
      };
      const links = () =>
        crm.formsToRequests.find({
          params: {
            filters: {
              and: [{ column: "formId", method: "eq", value: form.id }],
            },
          },
        });
      const notify = jest.spyOn(subject, "notify").mockResolvedValue(null);
      const canPost = (path: string) =>
        subject.isAuthorized({
          permission: { type: "HTTP", method: "POST", route: path },
          authorization: { value: first.jwt },
        });
      await expect(canPost(route(first.id))).resolves.toMatchObject({
        ok: true,
      });
      await expect(canPost("/api/crm/requests")).rejects.toThrow(
        "Permission error",
      );
      expect(
        (await submit(`/api/crm/forms/${form.id}/requests`, first.jwt)).status,
      ).toBe(404);
      expect((await submit(route(first.id))).status).toBe(400);
      expect((await submit(route(first.id), other.jwt)).status).toBe(401);
      expect(await links()).toHaveLength(0);
      expect(notify).not.toHaveBeenCalled();

      const receipt = async ({ id, jwt }: typeof first) => {
        const response = await submit(route(id), jwt);
        expect(response.status).toBe(200);
        const result = (await response.json()) as {
          data: { submissionResult: { requestId: string; replayed: boolean } };
        };
        return result.data.submissionResult;
      };
      const saved = await receipt(first);
      expect(saved.replayed).toBe(false);
      expect(await crm.request.findById({ id: saved.requestId })).toMatchObject(
        {
          payload: { subjectId: first.id, formId: form.id, submissionId },
        },
      );
      const queued = notify.mock.calls.length;
      expect(queued).toBeGreaterThan(0);
      expect(await receipt(first)).toMatchObject({
        requestId: saved.requestId,
        replayed: true,
      });
      expect((await submit(route(first.id), first.jwt, [])).status).toBe(409);
      expect(notify).toHaveBeenCalledTimes(queued);
      const separate = await receipt(other);
      expect(separate.requestId).not.toBe(saved.requestId);
      expect(
        await crm.request.findById({ id: separate.requestId }),
      ).toMatchObject({
        payload: { subjectId: other.id, formId: form.id, submissionId },
      });
      expect(await links()).toHaveLength(2);
      throw rollback;
    }),
  );
  await expect(run).rejects.toBe(rollback);
});

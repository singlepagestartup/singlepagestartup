/**
 * Given a form, a guest and an account with their own access tokens
 * When a visitor retries a submission or changes the claimed author
 * Then each author keeps one Request, and a failed email job does not undo Telegram delivery.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { sql } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { bootstrap as bootstrapForm } from "@sps/crm/models/form/backend/app/api/src/lib/bootstrap";
import { bootstrap as bootstrapStepsToInputs } from "@sps/crm/relations/steps-to-inputs/backend/app/api/src/lib/bootstrap";
import { route as stepsToInputsRoute } from "@sps/crm/relations/steps-to-inputs/sdk/model";
import { Middleware as IsAuthorizedMiddleware } from "../../../../libs/middlewares/src/lib/is-authorized";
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
      const input = await crm.input.create({
        data: {
          variant: "text-default",
          type: "text",
          title: { en: "Question" },
          isRequired: true,
        },
      });
      await crm.stepsToInputs.create({
        data: { stepId: step.id, inputId: input.id },
      });
      const answer = { id: input.id, string: "Please contact me." };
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
      const outsider = `${randomUUID()}@example.test`;
      const other = await visitor(outsider);
      const submissionId = randomUUID();
      const route = (id: string) =>
        `/api/rbac/subjects/${id}/crm-module/form/${form.id}/request`;
      const submit = (
        path: string,
        jwt?: string,
        steps: IRequestSubmission["steps"] = [
          { id: step.id, inputs: [answer] },
        ],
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
      const { module: rbac } = subject;
      const { notification, broadcast } = subject.modules;
      const where = (column: string, value: string) => ({
        params: {
          filters: { and: [{ column, method: "eq" as const, value }] },
        },
      });
      const [role] = await rbac.role.find(where("slug", "admin"));
      const adminEmail = `${randomUUID()}@example.test`;
      const chatId = `-100${Date.now()}`;
      const userId = String(Date.now());
      const emailAdmin = await visitor(adminEmail);
      const telegramAdmin = await visitor();
      for (const account of [chatId, userId]) {
        const telegram = await rbac.identity.create({
          data: { provider: "telegram", account },
        });
        await rbac.subjectsToIdentities.create({
          data: { subjectId: telegramAdmin.id, identityId: telegram.id },
        });
      }
      for (const recipient of [emailAdmin, telegramAdmin, await visitor()]) {
        await rbac.subjectsToRoles.create({
          data: { subjectId: recipient.id, roleId: role.id },
        });
      }
      const deliveries = (receiver: string) =>
        notification.notification.find(where("reciever", receiver));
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
      expect(await deliveries(adminEmail)).toHaveLength(0);
      expect(await deliveries(chatId)).toHaveLength(0);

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
      expect(saved).toMatchObject({ notificationStatus: "queued" });
      const [channel] = await broadcast.channel.find(
        where("slug", "notification-delivery"),
      );
      const [topic] = await notification.topic.find(
        where("slug", "information"),
      );
      for (const [receiver, variant] of [
        [adminEmail, "generate-email-crm-form-request-created-admin"],
        [chatId, "generate-telegram-crm-form-request-created-admin"],
        [userId, "generate-telegram-crm-form-request-created-admin"],
      ]) {
        const rows = await deliveries(receiver);
        expect(rows).toHaveLength(1);
        const [row] = rows;
        expect(row).toMatchObject({
          status: "new",
          data: {
            crm: {
              form: {
                id: form.id,
                steps: [
                  {
                    id: step.id,
                    inputs: [{ ...answer, title: { en: "Question" } }],
                  },
                ],
              },
            },
            rbac: { subject: { id: first.id } },
          },
        });
        const [link] = await notification.notificationsToTemplates.find(
          where("notificationId", row.id),
        );
        expect(
          await notification.template.findById({ id: link.templateId }),
        ).toMatchObject({ variant });
        expect(
          await notification.topicsToNotifications.find(
            where("notificationId", row.id),
          ),
        ).toMatchObject([{ topicId: topic.id }]);
        expect(
          await broadcast.channel.queue.states(channel.id, [row.id]),
        ).toHaveLength(1);
      }
      expect(await deliveries(outsider)).toHaveLength(0);
      expect(await receipt(first)).toMatchObject({
        requestId: saved.requestId,
        replayed: true,
      });
      expect((await submit(route(first.id), first.jwt, [])).status).toBe(409);
      expect(await deliveries(adminEmail)).toHaveLength(1);
      expect(await deliveries(chatId)).toHaveLength(1);
      // Abort the SQL statement after the actual email job has been written.
      // Only that savepoint should roll back, including its delivery job.
      const notify = subject.notify.bind(subject);
      let failedId: string | undefined;
      const failEmail = jest
        .spyOn(subject, "notify")
        .mockImplementation(async (props) => {
          const result = await notify(props);
          const email = result?.notificationService.notifications.find(
            (row) => row.reciever === adminEmail,
          );
          if (email) {
            failedId = email.id;
            await subject.repository.db.execute(sql`select 1 / 0`);
          }
          return result;
        });
      const separate = await receipt(other);
      failEmail.mockRestore();
      expect(separate).toMatchObject({
        saved: true,
        notificationStatus: "failed",
        replayed: false,
      });
      if (!failedId) {
        throw new Error("The email job was never scheduled");
      }
      expect(
        await broadcast.channel.queue.states(channel.id, [failedId]),
      ).toHaveLength(0);
      expect(await receipt(other)).toMatchObject({
        ...separate,
        notificationStatus: "queued",
        replayed: true,
      });
      expect(
        await broadcast.channel.queue.states(channel.id, [failedId]),
      ).toHaveLength(1);
      await receipt(other);
      expect(await deliveries(adminEmail)).toHaveLength(2);
      expect(await deliveries(chatId)).toHaveLength(2);
      expect(separate.requestId).not.toBe(saved.requestId);
      expect(
        await crm.request.findById({ id: separate.requestId }),
      ).toMatchObject({
        payload: {
          subjectId: other.id,
          formId: form.id,
          submissionId,
          notificationStatus: "queued",
        },
      });
      expect(await links()).toHaveLength(2);
      throw rollback;
    }),
  );
  await expect(run).rejects.toBe(rollback);
});

it("keeps write authorization on the CRM Step–Input association inspected in Admin V2", async () => {
  const rollback = new Error("Rollback Step–Input access fixtures");
  const run = getDrizzle({}).transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      const assembly = createAppAssembly();
      configureSubjectRecordAccess(assembly);
      const { app: subjectApp, service: subject } = await bootstrap(assembly);
      const { app: relationApp } = await bootstrapStepsToInputs(assembly);
      const { module: rbac } = subject;
      const crm = subject.modules.crm;
      const step = await crm.step.create({ data: {} });
      const input = await crm.input.create({
        data: {
          variant: "text-default",
          type: "text",
          title: { en: "Question" },
        },
      });
      const link = await crm.stepsToInputs.create({
        data: { stepId: step.id, inputId: input.id, orderIndex: 1 },
      });
      const tokenForRole = async (slug: string) => {
        const [role] = await rbac.role.find({
          params: {
            filters: { and: [{ column: "slug", method: "eq", value: slug }] },
          },
        });
        expect(role).toBeDefined();
        const { id } = await subject.create({ data: {} });
        const identity = await rbac.identity.create({
          data: { provider: "email", account: `${randomUUID()}@example.test` },
        });
        await rbac.subjectsToIdentities.create({
          data: { subjectId: id, identityId: identity.id },
        });
        await rbac.subjectsToRoles.create({
          data: { subjectId: id, roleId: role.id },
        });
        return signJwt(
          { subjectId: id, type: "access", lifetimeInSeconds: 300 },
          RBAC_JWT_SECRET!,
        );
      };
      const user = await tokenForRole("user");
      const admin = await tokenForRole("admin");
      const authorization = new Hono();
      authorization.route("/api/rbac/subjects", subjectApp.hono);
      const http = new Hono();
      http.use(
        new IsAuthorizedMiddleware({
          dispatchAuthorizationRequest: async (url, init) =>
            authorization.request(url.pathname + url.search, init),
        }).init(),
      );
      http.route(stepsToInputsRoute, relationApp.hono);
      const relationUrl = `${stepsToInputsRoute}/${link.id}`;
      const patchOrder = (jwt: string) => {
        const body = new FormData();
        body.set("data", JSON.stringify({ orderIndex: 2 }));
        return http.request(relationUrl, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${jwt}` },
          body,
        });
      };
      expect((await patchOrder(user)).status).toBe(403);
      expect(await crm.stepsToInputs.findById({ id: link.id })).toMatchObject({
        orderIndex: 1,
      });
      const allowed = await patchOrder(admin);
      expect(allowed.status).toBe(200);
      expect(await allowed.json()).toMatchObject({
        data: { id: link.id, orderIndex: 2 },
      });
      expect(await crm.stepsToInputs.findById({ id: link.id })).toMatchObject({
        stepId: step.id,
        inputId: input.id,
        orderIndex: 2,
      });
      throw rollback;
    }),
  );
  await expect(run).rejects.toBe(rollback);
});

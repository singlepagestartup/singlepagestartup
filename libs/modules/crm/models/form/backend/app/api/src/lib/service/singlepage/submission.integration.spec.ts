import { Hono } from "hono";
import { Handler } from "../../controller/singlepage/request/create";
import { DirectSubmission } from "./direct-submission";
import { ConsistencyStore } from "@sps/providers-db";
import {
  createAppAssembly,
  configureRecordAccess,
  resourceIdentity,
  scopeDependencyKey,
} from "@sps/shared-backend-api";
import { randomUUID } from "node:crypto";
import { Service } from "@sps/crm/models/request/backend/app/api/src/lib/service";
import { serviceBootstrap as requestOwner } from "@sps/crm/models/request/backend/app/api/src/lib/bootstrap";
import { Repository } from "@sps/crm/models/request/backend/app/api/src/lib/repository";
import { Configuration } from "@sps/crm/models/request/backend/app/api/src/lib/configuration";
import { Service as FormService } from "@sps/crm/models/form/backend/app/api/src/lib/service";
import { serviceBootstrap as formOwner } from "@sps/crm/models/form/backend/app/api/src/lib/bootstrap";
import { Repository as FormRepository } from "@sps/crm/models/form/backend/app/api/src/lib/repository";
import { Configuration as FormConfiguration } from "@sps/crm/models/form/backend/app/api/src/lib/configuration";
import { Service as FormsToRequestsService } from "@sps/crm/relations/forms-to-requests/backend/app/api/src/lib/service";
import { serviceBootstrap as relationOwner } from "@sps/crm/relations/forms-to-requests/backend/app/api/src/lib/bootstrap";
import { Repository as FormsToRequestsRepository } from "@sps/crm/relations/forms-to-requests/backend/app/api/src/lib/repository";
import { Configuration as FormsToRequestsConfiguration } from "@sps/crm/relations/forms-to-requests/backend/app/api/src/lib/configuration";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";

class EffectiveRequestService extends Service {
  declare repository: Repository;
  override create(props: { data: any }) {
    return super.create({
      data: {
        ...props.data,
        payload: { ...props.data.payload, effectiveRequest: "startup" },
      },
    });
  }
}
class EffectiveRelationService extends FormsToRequestsService {
  declare repository: FormsToRequestsRepository;
  override create(props: { data: any }) {
    return super.create({
      data: { ...props.data, variant: "startup-relation" },
    });
  }
}
const recordAccess = {
  create: jest.fn(),
  remove: jest.fn(),
  visibility: async () => () => undefined,
};
const formAssembly = createAppAssembly();
configureRecordAccess(recordAccess, formAssembly);
const form = new FormService(
  new FormRepository(new FormConfiguration()),
).withAppAssembly(formAssembly);

function formWithOverrides(
  request: Service,
  relations: FormsToRequestsService,
) {
  const assembly = createAppAssembly(({ overrideService }) => {
    overrideService(requestOwner, request);
    overrideService(relationOwner, relations);
  });
  configureRecordAccess(recordAccess, assembly);
  return formOwner.createService(assembly);
}

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("serializes concurrent retries into one committed Request and relation while preserving effective service overrides", async () => {
  const owner = await form.create({ data: { slug: `pr374-${randomUUID()}` } });
  const request = new EffectiveRequestService(
    new Repository(new Configuration()),
  );
  const relations = new EffectiveRelationService(
    new FormsToRequestsRepository(new FormsToRequestsConfiguration()),
  );
  const requestDb = request.repository.db;
  const relationDb = relations.repository.db;
  const key = `pr374-${randomUUID()}`;
  const submissions = formWithOverrides(request, relations);
  let requestId: string | undefined;
  try {
    const results = await Promise.all(
      [1, 2].map(() =>
        submissions.submit({
          key,
          digest: "digest",
          formId: owner.id,
          payload: { formId: owner.id },
        }),
      ),
    );
    requestId = results[0].request.id;
    expect(results[1].request.id).toBe(requestId);
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(results[0].request.payload?.effectiveRequest).toBe("startup");
    const links = await relations.find({
      params: {
        filters: { and: [{ column: "formId", method: "eq", value: owner.id }] },
      },
    });
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ requestId, variant: "startup-relation" });
    const store = new ConsistencyStore();
    const dependency = scopeDependencyKey(
      resourceIdentity(request.repository.Table),
      "id",
      requestId!,
    );
    expect(
      BigInt((await store.versions([dependency]))[dependency]),
    ).toBeGreaterThan(0n);
    await expect(
      submissions.submit({
        key,
        digest: "changed",
        formId: owner.id,
        payload: {},
      }),
    ).rejects.toThrow("different values");
    expect(request.repository.db).toBe(requestDb);
    expect(relations.repository.db).toBe(relationDb);
  } finally {
    if (requestId) {
      await request.delete({ id: requestId });
    }
    await form.delete({ id: owner.id });
  }
});

it("rolls back both records when the relation service fails after its insert", async () => {
  class FailingRelationService extends FormsToRequestsService {
    override async create(props: { data: any }): Promise<never> {
      await super.create(props);
      throw new Error("relation failure");
    }
  }
  const owner = await form.create({ data: { slug: `pr374-${randomUUID()}` } });
  const request = new Service(new Repository(new Configuration()));
  const relations = new FailingRelationService(
    new FormsToRequestsRepository(new FormsToRequestsConfiguration()),
  );
  const submissions = formWithOverrides(request, relations);
  const key = `pr374-${randomUUID()}`;
  try {
    await expect(
      submissions.submit({
        key,
        digest: "digest",
        formId: owner.id,
        payload: {},
      }),
    ).rejects.toThrow("relation failure");
    expect(
      await request.findSubmission({ key, digest: "digest" }),
    ).toBeUndefined();
    expect(
      await relations.find({
        params: {
          filters: {
            and: [{ column: "formId", method: "eq", value: owner.id }],
          },
        },
      }),
    ).toEqual([]);
  } finally {
    await form.delete({ id: owner.id });
  }
});

it("isolates direct multipart retries, hides anonymous receipts and rolls back an enqueue failure", async () => {
  const request = new Service(new Repository(new Configuration()));
  const relations = new FormsToRequestsService(
    new FormsToRequestsRepository(new FormsToRequestsConfiguration()),
  );
  const submissions = formWithOverrides(request, relations);
  const owner = await form.create({
    data: { slug: `issue-213-${randomUUID()}` },
  });
  const submissionId = randomUUID();
  const handler = new Handler(submissions);
  const route = new Hono<{ Variables: { signedInSubjectId: string } }>();
  const sender = randomUUID();
  route.post("/:id/requests", (c) => {
    if (c.req.header("X-Test-Authenticated"))
      c.set("signedInSubjectId", sender);
    return handler.execute(c);
  });
  const send = (data: object, authenticated = true) => {
    const body = new FormData();
    body.set("data", JSON.stringify(data));
    body.set("submissionId", submissionId);
    return route.request(`/${owner.id}/requests`, {
      method: "POST",
      body,
      headers: authenticated ? { "X-Test-Authenticated": "yes" } : {},
    });
  };
  const links = () =>
    relations.find({
      params: {
        filters: { and: [{ column: "formId", method: "eq", value: owner.id }] },
      },
    });
  const enqueue = jest
    .spyOn(DirectSubmission.prototype as any, "enqueue")
    .mockRejectedValueOnce(new Error("Queue unavailable"))
    .mockResolvedValue(undefined);
  try {
    const data = { answer: "example", items: [1, 2] };
    expect((await send(data)).status).toBeGreaterThanOrEqual(400);
    expect(await links()).toEqual([]);
    const pair = await Promise.all([
      send(data),
      send({ items: [1, 2], answer: "example" }),
    ]);
    expect(pair.map((response) => response.status)).toEqual([201, 201]);
    const [first, second] = await Promise.all(
      pair.map(async (response) => {
        const body = (await response.json()) as {
          data: {
            formsToRequests: { request: { id: string; payload: unknown } }[];
          };
        };
        return body.data.formsToRequests[0].request;
      }),
    );
    expect(second.id).toBe(first.id);
    expect(first.payload).toEqual(data);
    expect((await send({ answer: "changed" })).status).toBe(409);
    expect(await links()).toHaveLength(1);
    expect(enqueue).toHaveBeenCalledTimes(2);
    expect((await send(data, false)).status).toBe(201);
    const replay = await send(data, false);
    expect(replay.status).toBe(409);
    expect(await replay.text()).not.toContain(data.answer);
    expect(await links()).toHaveLength(2);
  } finally {
    enqueue.mockRestore();
    for (const link of await links())
      await request.delete({ id: link.requestId });
    await form.delete({ id: owner.id });
  }
});

/**
 * BDD Suite: CRM form submissions.
 * Given an existing form and the effective CRM services
 * When a submission is retried or a write fails
 * Then successful retries share one Request and relation, and failed writes roll back
 */
import { purgeFixture } from "../../../../../../../../../../../../../tools/testing/purge-fixture";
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
  const onSaved = jest
    .fn<Promise<void>, [string]>()
    .mockResolvedValue(undefined);
  let requestId: string | undefined;
  try {
    const results = await Promise.all(
      [1, 2].map(() =>
        submissions.submit(
          {
            key,
            digest: "digest",
            formId: owner.id,
            payload: { formId: owner.id },
          },
          onSaved,
        ),
      ),
    );
    requestId = results[0].request.id;
    expect(results[1].request.id).toBe(requestId);
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(results[0].request.payload?.effectiveRequest).toBe("startup");
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledWith(requestId);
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
      await purgeFixture(request.repository, requestId);
    }
    await purgeFixture(form.repository, owner.id);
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
    await purgeFixture(form.repository, owner.id);
  }
});

it("lets the same submission retry after the save callback rolls back the Request and relation", async () => {
  const request = new Service(new Repository(new Configuration()));
  const relations = new FormsToRequestsService(
    new FormsToRequestsRepository(new FormsToRequestsConfiguration()),
  );
  const submissions = formWithOverrides(request, relations);
  const owner = await form.create({
    data: { slug: `issue-213-${randomUUID()}` },
  });
  const submission = {
    key: `issue-213-${randomUUID()}`,
    digest: "digest",
    formId: owner.id,
    payload: { answer: "example" },
  };
  const findLinks = () =>
    relations.find({
      params: {
        filters: { and: [{ column: "formId", method: "eq", value: owner.id }] },
      },
    });
  const onSaved = jest
    .fn<Promise<void>, [string]>()
    .mockRejectedValueOnce(new Error("Queue unavailable"))
    .mockResolvedValue(undefined);
  try {
    await expect(submissions.submit(submission, onSaved)).rejects.toThrow(
      "Queue unavailable",
    );
    expect(await request.findSubmission(submission)).toBeUndefined();
    expect(await findLinks()).toEqual([]);

    const saved = await submissions.submit(submission, onSaved);
    expect(saved.created).toBe(true);
    expect(await request.findSubmission(submission)).toMatchObject({
      id: saved.request.id,
      payload: submission.payload,
    });
    expect(await findLinks()).toMatchObject([{ requestId: saved.request.id }]);
    expect(onSaved).toHaveBeenLastCalledWith(saved.request.id);
  } finally {
    const persisted = await request.findSubmission(submission);
    if (persisted) {
      await purgeFixture(request.repository as Repository, persisted.id);
    }
    await purgeFixture(form.repository, owner.id);
  }
});

import { randomUUID } from "node:crypto";
import { apiPair, ok, request } from "../api";
import qs from "qs";

interface IAction {
  id: string;
  consumedAt: string | null;
  payload: { type: string; oauth: { consumedAt: string | null } };
}

interface IExchange {
  data?: { jwt: string; refresh: string };
}

const [primary, secondary] = apiPair();
const actions = new Set<string>();
const subjects = new Set<string>();
const identities = new Set<string>();

async function action(payload: Record<string, unknown>) {
  const { data } = await ok<{ data: IAction }>(primary, {
    method: "POST",
    path: "/api/rbac/actions",
    operator: true,
    data: { payload, expiresAt: new Date(Date.now() + 120000).toISOString() },
  });
  actions.add(data.id);
  return data;
}

afterEach(async () => {
  const targets = Array.from(actions, (id) => `/api/rbac/actions/${id}`);
  const filtered = (path: string, column: string, value: string) =>
    `${path}?${qs.stringify({ filters: { and: [{ column, method: "eq", value }] } })}`;
  for (const id of subjects) {
    targets.push(`/api/rbac/subjects/${id}`);
    const { data: profiles } = await ok<{
      data: { socialModuleProfileId: string }[];
    }>(primary, {
      path: filtered(
        "/api/rbac/subjects-to-social-module-profiles",
        "subjectId",
        id,
      ),
      operator: true,
    });
    targets.push(
      ...profiles.map(
        ({ socialModuleProfileId }) =>
          `/api/social/profiles/${socialModuleProfileId}`,
      ),
    );
    const { data: roles } = await ok<{ data: { id: string }[] }>(primary, {
      path: filtered("/api/rbac/roles", "slug", `subject-${id}-profiles-owner`),
      operator: true,
    });
    for (const role of roles) {
      const { data: permissions } = await ok<{
        data: { permissionId: string }[];
      }>(primary, {
        path: filtered("/api/rbac/roles-to-permissions", "roleId", role.id),
        operator: true,
      });
      targets.push(
        ...permissions.map(
          ({ permissionId }) => `/api/rbac/permissions/${permissionId}`,
        ),
      );
      targets.push(`/api/rbac/roles/${role.id}`);
    }
  }
  for (const id of identities) targets.push(`/api/rbac/identities/${id}`);
  const failed: unknown[] = [];
  for (const path of targets) {
    try {
      const { status } = await request(primary, {
        method: "DELETE",
        path,
        operator: true,
      });
      if (status !== 404 && (status < 200 || status >= 300)) {
        failed.push(new Error(`DELETE ${path} returned ${status}`));
      }
    } catch (error) {
      failed.push(error);
    }
  }
  actions.clear();
  subjects.clear();
  identities.clear();
  if (failed.length) {
    throw new AggregateError(failed, "Issue 213 OAuth fixture cleanup failed");
  }
});

it("claims one OAuth state across both processes before the callback could contact a provider", async () => {
  const state = await action({
    type: "oauth-state",
    oauth: {
      provider: "google",
      flow: "signin",
      consumedAt: null,
      redirectTo: "/",
    },
  });
  const received = await Promise.all(
    [primary, secondary].map((host) => {
      const consumedAt = new Date().toISOString();
      // The callback uses this operator route before it calls Google.
      return ok<{ data: IAction | null }>(host, {
        method: "POST",
        path: `/api/rbac/actions/${state.id}/consume`,
        operator: true,
        data: {
          data: {
            consumedAt,
            payload: {
              ...state.payload,
              oauth: { ...state.payload.oauth, consumedAt },
            },
          },
          filters: { and: [{ column: "consumedAt", method: "isNull" }] },
        },
      });
    }),
  );
  const [winner] = received.flatMap(({ data }) => (data ? [data] : []));
  expect(received.filter(({ data }) => data === null)).toHaveLength(1);
  expect(winner?.id).toBe(state.id);
  const saved = await ok<{ data: IAction }>(secondary, {
    path: `/api/rbac/actions/${state.id}`,
    operator: true,
  });
  expect(saved.data.consumedAt).toBe(winner.consumedAt);
  expect(saved.data.payload.oauth.consumedAt).toBe(
    winner.payload.oauth.consumedAt,
  );
});

it("issues one session when both processes redeem the same internal OAuth exchange cookie", async () => {
  const slug = `oauth-213-${randomUUID()}`;
  const create = async (path: string, data: Record<string, string>) =>
    (
      await ok<{ data: { id: string } }>(primary, {
        method: "POST",
        path,
        operator: true,
        data,
      })
    ).data;
  const buyer = await create("/api/rbac/subjects", {
    slug,
    variant: "default",
  });
  subjects.add(buyer.id);
  const identity = await create("/api/rbac/identities", {
    email: `${slug}@example.invalid`,
  });
  identities.add(identity.id);
  await create("/api/rbac/subjects-to-identities", {
    subjectId: buyer.id,
    identityId: identity.id,
  });
  const code = await action({
    type: "oauth-exchange",
    oauth: { provider: "google", subjectId: buyer.id, consumedAt: null },
  });
  const input = {
    method: "POST" as const,
    path: "/api/rbac/subjects/authentication/oauth/exchange",
    cookie: `rbac.oauth.exchange-code=${code.id}`,
  };
  const results = await Promise.all(
    [primary, secondary].map((host) => request<IExchange>(host, input)),
  );
  expect(results.map(({ status }) => status).sort()).toEqual([201, 401]);
  const issued = results.find(({ status }) => status === 201)?.body.data;
  expect(issued?.jwt).toBeTruthy();
  expect(issued?.refresh).toBeTruthy();
  expect(
    results.find(({ status }) => status === 401)?.body.data,
  ).toBeUndefined();
  const me = await ok<{ data: { id: string } }>(secondary, {
    path: "/api/rbac/subjects/authentication/me",
    jwt: issued?.jwt,
  });
  expect(me.data.id).toBe(buyer.id);
  expect((await request(secondary, input)).status).toBe(401);
});

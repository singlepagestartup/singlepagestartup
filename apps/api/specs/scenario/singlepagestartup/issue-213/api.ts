import qs from "qs";
import { getApiUrl, getRequiredEnv } from "../issue-152/test-utils/env";

interface IRequest {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  jwt?: string;
  operator?: boolean;
  data?: Record<string, unknown>;
  json?: Record<string, unknown>;
  cookie?: string;
}

interface IResponse<T> {
  status: number;
  body: T;
}

export function apiPair() {
  const primary = new URL(getApiUrl());
  const secondary = new URL(
    process.env["SCENARIO_SECOND_API_URL"] ?? "http://127.0.0.1:4001",
  );
  if (
    primary.port === secondary.port ||
    [primary, secondary].some(
      (url) =>
        url.protocol !== "http:" ||
        !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    )
  ) {
    throw new Error(
      "Issue 213 scenarios require two distinct loopback API instances",
    );
  }
  return [primary, secondary] as const;
}

export async function request<T>(
  base: URL,
  input: IRequest,
): Promise<IResponse<T>> {
  const headers = new Headers();
  if (input.jwt) {
    headers.set("Authorization", `Bearer ${input.jwt}`);
  }
  if (input.operator) {
    headers.set("X-RBAC-SECRET-KEY", getRequiredEnv("RBAC_SECRET_KEY"));
  }
  if (input.cookie) {
    headers.set("Cookie", input.cookie);
  }
  let body: URLSearchParams | string | undefined;
  if (input.data) {
    body = new URLSearchParams({ data: JSON.stringify(input.data) });
  } else if (input.json) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(input.json);
  }
  const response = await fetch(new URL(input.path, base), {
    method: input.method ?? "GET",
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { error: text };
  }
  return { status: response.status, body: parsed as T };
}

export async function ok<T>(base: URL, input: IRequest): Promise<T> {
  const response = await request<T>(base, input);
  if (response.status < 200 || response.status >= 300) {
    const message = (response.body as { error?: string })?.error;
    throw new Error(
      `${input.method ?? "GET"} ${input.path} on ${base.origin} returned ${response.status}${message ? ` (${message})` : ""}`,
    );
  }
  return response.body;
}

// A failed request must not start cleanup while the other API is still writing.
export async function concurrentRequests<T>(requests: Promise<T>[]) {
  const results = await Promise.allSettled(requests);
  return results.map((result) => {
    if (result.status === "rejected") throw result.reason;
    return result.value;
  });
}

export async function purchaseHistory<T>(
  host: URL,
  buyer: { id: string; jwt: string },
) {
  const params = qs.stringify({
    filters: { and: [{ column: "type", method: "eq", value: "history" }] },
    includePurchaseDetails: true,
  });
  const { data } = await ok<{ data: T[] }>(host, {
    path: `/api/rbac/subjects/${buyer.id}/ecommerce-module/orders?${params}`,
    jwt: buyer.jwt,
  });
  return data;
}

export async function anonymousSubject(base: URL) {
  const { data } = await ok<{ data: { jwt: string } }>(base, {
    path: "/api/rbac/subjects/authentication/init",
  });
  const payload = JSON.parse(
    Buffer.from(data.jwt.split(".")[1], "base64url").toString(),
  );
  return { id: payload.subject.id as string, jwt: data.jwt };
}

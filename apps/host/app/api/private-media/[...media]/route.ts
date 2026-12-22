import {
  api as rbacModuleSubjectApi,
  privateMediaTarget as rbacModuleSubjectPrivateMediaTarget,
} from "@sps/rbac/models/subject/sdk/server";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface IRouteContext {
  params: Promise<{ media: string[] }>;
}

const mediaHeaders = [
  "Accept-Ranges",
  "Content-Disposition",
  "Content-Length",
  "Content-Range",
  "Content-Security-Policy",
  "Content-Type",
  "ETag",
  "Last-Modified",
];

function responseHeaders() {
  return new Headers({
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "sandbox; default-src 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
  });
}

async function relay(
  request: NextRequest,
  context: IRouteContext,
  method: "GET" | "HEAD",
) {
  const headers = responseHeaders();
  const target = rbacModuleSubjectPrivateMediaTarget.safeParse(
    (await context.params).media,
  );
  if (!target.success) return new Response(null, { status: 404, headers });

  const jwt = request.cookies.get("rbac.subject.jwt")?.value;
  if (!jwt) return new Response(null, { status: 401, headers });

  try {
    const upstream = await rbacModuleSubjectApi.privateMediaResponse({
      target: target.data,
      accessToken: jwt,
      method,
      destination: request.headers.get("Sec-Fetch-Dest"),
      range: request.headers.get("Range"),
      ifRange: request.headers.get("If-Range"),
      signal: request.signal,
    });
    const success = upstream.status === 200 || upstream.status === 206;
    const hasBody = method === "GET" && success;
    if (success || upstream.status === 416) {
      for (const header of mediaHeaders) {
        const value = upstream.headers.get(header);
        if (value) headers.set(header, value);
      }
    }
    const contentEncoding = upstream.headers.get("Content-Encoding");
    if (success && contentEncoding && contentEncoding !== "identity") {
      // Fetch may decompress the body, which would invalidate byte offsets.
      await upstream.body?.cancel();
      return new Response(null, { status: 502, headers: responseHeaders() });
    }
    if (!success) headers.delete("Content-Length");
    if (!hasBody) await upstream.body?.cancel();
    return new Response(hasBody ? upstream.body : null, {
      status: upstream.status,
      headers,
    });
  } catch {
    return new Response(null, { status: 502, headers: responseHeaders() });
  }
}

export function GET(request: NextRequest, context: IRouteContext) {
  return relay(request, context, "GET");
}

export function HEAD(request: NextRequest, context: IRouteContext) {
  return relay(request, context, "HEAD");
}

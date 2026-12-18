import { AUTHORIZATION_REJECTED_EVENT } from "./constants";
import { ContentfulStatusCode } from "hono/utils/http-status";
import {
  CONSISTENCY_HEADER,
  CONSISTENCY_RESPONSE_EVENT,
} from "./constants/consistency";
import { publishConsistencyResponse } from "./consistency-response";

const browserGlobals = globalThis as typeof globalThis & {
  window?: unknown;
};
const isServer = typeof browserGlobals.window === "undefined";
const isDebug =
  process.env.NODE_ENV === "development" || process.env.DEBUG === "true";

// Only the session owner can confirm that a delayed 401 still concerns
// the current account. A response alone cannot identify its bearer.
function requestAuthorizationCheck() {
  const browserWindow = browserGlobals.window as
    { dispatchEvent: (event: Event) => void } | undefined;

  browserWindow?.dispatchEvent(new Event(AUTHORIZATION_REJECTED_EVENT));
}

async function util<T>(props: {
  res: Response;
  catchErrors?: boolean;
  silentErrorStatuses?: number[];
  onUnauthorized?: () => void;
}): Promise<T | undefined> {
  if (!props.res.ok) {
    let errorJson;
    const errorMessages: string[] = [];
    let causes: { message: string; stack?: string }[] = [];

    try {
      // Clone response before reading to avoid "body already used" error
      const clonedRes = props.res.clone();
      errorJson = await clonedRes.json();
    } catch {
      // Not JSON
    }

    const primaryMessage =
      errorJson?.error ||
      errorJson?.message ||
      errorJson?.data ||
      (Array.isArray(errorJson?.cause)
        ? errorJson.cause[0]?.message
        : errorJson?.cause);
    const responseRequestId = props.res.headers.get("x-request-id");
    const requestId =
      typeof errorJson?.requestId === "string" && errorJson.requestId.trim()
        ? errorJson.requestId.trim()
        : responseRequestId?.trim() || undefined;

    if (primaryMessage) {
      errorMessages.push(primaryMessage);
    }

    if (errorJson?.cause) {
      if (Array.isArray(errorJson.cause)) {
        causes = errorJson.cause.map((e) => ({
          message: e.message,
          stack: isDebug ? e.stack?.replace(/\n/g, "\\n") : undefined,
        }));
      } else {
        causes.push({
          message: errorJson.cause,
          stack: isDebug ? errorJson?.stack?.replace(/\n/g, "\\n") : undefined,
        });
      }
    }

    if (!primaryMessage) {
      const currentErrorMessage = `${props.res.status} | ${props.res.statusText}`;
      causes.push({
        message: currentErrorMessage,
        stack: isDebug ? new Error().stack?.replace(/\n/g, "\\n") : undefined,
      });
      errorMessages.push(currentErrorMessage);
    }

    const errorPayload = {
      message: errorMessages[0] || "Unknown error",
      status: props.res.status,
      cause: causes,
      requestId,
    };

    if (props.catchErrors) {
      if (!props.silentErrorStatuses?.includes(props.res.status)) {
        console.error("❌ API Error:", JSON.stringify(errorPayload, null, 2));
      }

      return undefined;
    }

    if (isServer) {
      // Dynamic import to avoid bundling Hono on client
      const { HTTPException } = await import("hono/http-exception");

      throw new HTTPException(props.res.status as ContentfulStatusCode, {
        message: JSON.stringify(errorPayload),
        cause: errorPayload,
      });
    } else {
      if (errorPayload.status === 401) {
        if (props.onUnauthorized) props.onUnauthorized();
        else if (!/invalid credentials/i.test(errorPayload.message))
          requestAuthorizationCheck();
      }

      const clientError = new Error(
        errorPayload.message || "Unknown error",
      ) as Error & {
        status?: number;
        payload?: typeof errorPayload;
        rawMessage?: string;
      };

      clientError.name = "ClientResponseError";
      clientError.status = errorPayload.status;
      clientError.payload = errorPayload;
      clientError.rawMessage = JSON.stringify(errorPayload);

      throw clientError;
    }
  }

  try {
    const json = await props.res.json();
    const metadata = props.res.headers?.get?.(CONSISTENCY_HEADER);
    let decoded;
    try {
      if (metadata)
        decoded = JSON.parse(
          atob(metadata.replaceAll("-", "+").replaceAll("_", "/")),
        );
    } catch {}
    if (props.res.url)
      await publishConsistencyResponse({
        url: props.res.url,
        metadata: decoded?.protocol === 1 ? decoded : undefined,
      });
    if (
      decoded?.protocol === 1 &&
      decoded.audience !== "service" &&
      browserGlobals.window &&
      props.res.url
    )
      (
        browserGlobals.window as { dispatchEvent: (event: Event) => void }
      ).dispatchEvent(
        new CustomEvent(CONSISTENCY_RESPONSE_EVENT, {
          detail: { url: props.res.url, metadata: decoded },
        }),
      );
    return json as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    // Handle JSON parse errors or empty responses
    console.error("Failed to parse response JSON:", error);
    if (props.catchErrors) {
      return undefined;
    }
    throw error;
  }
}

export { util };

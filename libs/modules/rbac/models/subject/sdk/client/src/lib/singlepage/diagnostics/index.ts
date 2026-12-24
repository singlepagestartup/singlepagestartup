"use client";

import { useQuery, useQueryClient, hashKey } from "@tanstack/react-query";
import { useEffect, useRef, useSyncExternalStore, useReducer } from "react";
import { clientHost } from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { ageSummary } from "./aging";
import type {
  IDiagnosticQuery,
  IDiagnosticSummary,
  IDiagnosticWindow,
} from "@sps/shared-utils";
import {
  AUTHENTICATION_STORAGE_EVENT,
  readAuthenticationTokens,
} from "../authentication/persist-authentication-tokens";

const queryNamespace = "rbac.diagnostics";
const deadlines = new WeakMap<IDiagnosticWindow, number>();
let sessionState: ReturnType<typeof readAuthenticationTokens> | undefined;
let sessionVersion = 0;

function currentSession() {
  const session = readAuthenticationTokens();
  if (
    session.jwt !== sessionState?.jwt ||
    session.revision !== sessionState?.revision
  ) {
    sessionState = session;
    sessionVersion++;
  }
  return sessionVersion;
}

function subscribe(onChange: () => void) {
  // The access cookie can expire without emitting a storage event.
  const timer = setInterval(onChange, 1000);
  window.addEventListener(AUTHENTICATION_STORAGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    window.removeEventListener(AUTHENTICATION_STORAGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export interface IDiagnosticReadError extends Error {
  status?: number;
}

function useDiagnostics<Input, Result extends IDiagnosticWindow>(
  operation: string,
  input: Input | null | undefined,
  read: (
    input: Input,
    options: {
      host: string;
      options: { headers: Headers; signal: AbortSignal };
    },
  ) => Promise<Result>,
  refreshAt?: (data: Result) => number | undefined,
) {
  // The key changes with the access credential or local session revision.
  // Bearer tokens themselves never enter diagnostic query keys.
  const session = useSyncExternalStore(subscribe, currentSession, () => -1);
  const prefix = [queryNamespace, clientHost, session];
  const queryKey = [...prefix, operation, input];
  const keyHash = hashKey(queryKey);
  const client = useQueryClient();
  const previousSession = useRef(session);

  useEffect(() => {
    if (previousSession.current === session) return;
    const old = {
      queryKey: [queryNamespace, clientHost, previousSession.current],
    };
    previousSession.current = session;
    void client.cancelQueries(old);
    client.removeQueries(old);
  }, [session, client]);

  const result = useQuery<Result, IDiagnosticReadError>({
    queryKey,
    meta: { persist: false },
    enabled: session >= 0 && !!sessionState?.jwt && input != null,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    structuralSharing: false,
    placeholderData: undefined,
    initialData: undefined,
    networkMode: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    queryFn: async ({ signal }) => {
      if (input == null || currentSession() !== session)
        throw new DOMException("Session or query changed", "AbortError");
      const { jwt } = readAuthenticationTokens();
      const headers = new Headers();
      if (!jwt) throw new DOMException("Session ended", "AbortError");
      headers.set("Authorization", `Bearer ${jwt}`);
      const startedAt = Date.now();
      const data = await read(input, {
        host: clientHost,
        options: { headers, signal },
      });
      if (currentSession() !== session || signal.aborted)
        throw new DOMException("Session or query changed", "AbortError");
      if (data.expiresAt !== undefined) {
        // Account for clock skew between server and browser. Starting the
        // countdown at dispatch also excludes the response's transit time.
        deadlines.set(
          data,
          startedAt +
            (refreshAt?.(data) ?? Date.parse(data.expiresAt)) -
            Date.parse(data.serverTime),
        );
      }
      return data;
    },
  });

  const status = result.error?.status;
  const denied = status === 401 || status === 403;
  useEffect(() => {
    if (!denied) return;
    // Drop previous data across all three read operations after an access
    // refusal. Cancel concurrent requests so a late response cannot restore it.
    const filters = { queryKey: prefix };
    void client.cancelQueries(filters).then(() => {
      for (const query of client.getQueryCache().findAll(filters)) {
        // The rejected operation may be a nested detail that unmounts
        // immediately. Keep its refusal visible on the parent reader.
        if (
          query.state.error !== result.error ||
          query.state.data !== undefined
        ) {
          query.setState({
            data: undefined,
            dataUpdatedAt: 0,
            status: "error",
            error: result.error,
          });
        }
      }
    });
  }, [client, session, denied, result.errorUpdatedAt]);

  const deadline = result.data && deadlines.get(result.data);
  const expired = deadline !== undefined && Date.now() >= deadline;
  useEffect(() => {
    if (deadline === undefined) return;
    const expiresAt = deadline;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function check() {
      clearTimeout(timer);
      if (Date.now() >= expiresAt) {
        void client.resetQueries({ queryKey, exact: true });
        return;
      }
      timer = setTimeout(check, Math.min(expiresAt - Date.now(), 2147483647));
    }
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [deadline, keyHash, client, result.dataUpdatedAt]);

  // A transient refresh failure does not invalidate the current snapshot.
  // Never reuse it on a refusal, a missing event or an expired deadline.
  const transient =
    status === undefined || status === 408 || status === 429 || status >= 500;
  const data =
    input == null || expired || (result.isError && !transient)
      ? undefined
      : result.data;
  return {
    ...result,
    data,
    error: input == null ? null : result.error,
    isPending: result.isPending || (expired && !result.isError),
  };
}

export function diagnosticEvents(query?: IDiagnosticQuery | null) {
  return useDiagnostics("events", query, api.diagnosticEvents);
}

export function diagnosticSummary(query?: IDiagnosticQuery | null) {
  const result = useDiagnostics(
    "summary",
    query,
    api.diagnosticSummary,
    (snapshot: IDiagnosticSummary) => snapshot.aging?.refreshAt,
  );
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const snapshot = result.data;
  const aging = snapshot?.aging;
  const deadline = snapshot && deadlines.get(snapshot);
  const now = aging && deadline ? Date.now() - deadline + aging.refreshAt : 0;
  const next = aging?.changes.find((change) => change.at > now)?.at;
  useEffect(() => {
    if (!aging || !deadline || next === undefined) return;
    const timer = setTimeout(
      tick,
      Math.max(0, deadline - aging.refreshAt + next - Date.now()),
    );
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [next, aging, deadline]);
  return { ...result, data: snapshot ? ageSummary(snapshot, now) : undefined };
}

export function diagnosticEvent(eventId?: string | null) {
  return useDiagnostics("event", eventId, api.diagnosticEvent);
}

import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { listContentEntityRefs } from "./registry";
import { sdkSignatures, sdkFilePaths } from "./sdk-signatures";
import { sdkFileArguments } from "./sdk-files";

interface ICall {
  method: string;
  props: Record<string, unknown>;
  dryRun: boolean;
}

interface IQuery {
  query: string;
  limit: number;
  offset: number;
  includeDescriptions: boolean;
}

const recordTools: Record<string, string> = {
  find: "find",
  findById: "get",
  count: "count",
  create: "create",
  update: "update",
  delete: "delete-preview",
  restore: "restore",
  destroy: "destroy-preview",
};

// These operations negotiate credentials or depend on a different transport.
// Keep them discoverable without accepting passwords or returning session tokens.
const connectionOnly = new Set([
  "rbac.identity.emailAndPassword",
  "rbac.identity.changePassword",
  "rbac.subject.telegramBootstrap",
  "rbac.subject.telegramStorefront",
  "rbac.subject.customerWorkTelegramCheckout",
  "rbac.subject.privateMediaResponse",
  "rbac.subject.ecommerceModuleOrderFreezeSubscriptionPeriod",
  // Both operator routes take a payment intent ID, never a caller ID.
  "rbac.subject.ecommerceModuleOrderPaymentCheck",
  "rbac.subject.ecommerceModuleOrderPaymentProvider",
  "rbac.subject.ecommerceModuleOrderPaymentWebhook",
  "host.page.invalidateRedirects",
  "rbac.subject.connectAdminProvider",
  "rbac.subject.connectStoreProvider",
  "rbac.subject.rotateAdminProvider",
  "rbac.subject.rotateStoreProvider",
]);

function signatureFor(method: string) {
  const shared = "*" + method.slice(method.lastIndexOf("."));
  return sdkSignatures[method] ?? sdkSignatures[shared];
}

export function sdkCallMetadata({ method, dryRun }: ICall) {
  return dryRun || signatureFor(method)?.readOnly
    ? { method, readOnly: true }
    : undefined;
}

function describe(method: string) {
  const [module, entity, name, ...rest] = method.split(".");
  if (!name || rest.length) return;
  const ref = listContentEntityRefs().find(
    (item) => item.module === module && item.name === entity,
  );
  if (!ref) return;
  const entry = signatureFor(method);
  if (!entry) return;
  const { props: args, description } = entry;
  const subject = ref.key === "rbac.subject";
  const record = Object.hasOwn(recordTools, name);
  const actor = subject && !record && ("id" in args || "id?" in args);
  const transport =
    connectionOnly.has(method) ||
    (subject &&
      name.startsWith("authentication") &&
      !["authenticationMe", "authenticationIsAuthorized"].includes(name));
  const tool = record
    ? ref.kind + "-record-" + recordTools[name]
    : transport
      ? null
      : "sdk-call";
  const auth = transport
    ? "Requires its native session, credential or service transport. Not callable with a delegated content session."
    : actor
      ? "Signed-in caller. The connector binds Subject.id. The API checks the route Permission and stored relationships."
      : ref.key === "host.page" &&
          [
            "content",
            "search",
            "redirectByUrl",
            "urls",
            "urlSegmentValue",
            "resolvePageSeo",
          ].includes(name)
        ? "Public Host SDK read."
        : "Caller credentials forwarded to the SDK. The API checks the method's own Permission.";
  const props = { ...args };
  if (actor) {
    delete props.id;
    delete props["id?"];
  }
  return {
    ref,
    name,
    actor,
    details: {
      method,
      tool,
      authorization: auth,
      description,
      ...(tool === "sdk-call" && {
        props,
        ...(entry.readOnly && { readOnly: true }),
        ...(sdkFilePaths[method] && {
          file: "File = {fileName, mimeType, contentBase64} or {attachment: 1} for the first image supplied with this request, including an earlier image selected by the sender.",
        }),
      }),
    },
  };
}

export function discoverSdkMethods({
  query,
  limit,
  offset,
  includeDescriptions,
}: IQuery) {
  const exact = describe(query);
  if (exact) return exact.details;
  const terms = query.toLowerCase().split(/\s+/);
  const shared = Object.keys(sdkSignatures)
    .filter((key) => key.startsWith("*."))
    .map((key) => key.slice(1));
  const names = new Set(
    Object.keys(sdkSignatures).filter((key) => !key.startsWith("*.")),
  );
  for (const { key } of listContentEntityRefs()) {
    for (const suffix of shared) names.add(key + suffix);
  }
  const byName: string[] = [];
  const byDescription: string[] = [];
  for (const key of names) {
    const name = key.toLowerCase();
    if (terms.every((term) => name.includes(term))) byName.push(key);
    else {
      // Partial identifiers are useful. In prose, "author" must not
      // match "authorization".
      const words = signatureFor(key)
        .description.toLowerCase()
        .split(/[^a-z0-9]+/);
      if (
        terms.every(
          (term) =>
            name.includes(term) ||
            words.includes(term) ||
            words.includes(term + "s"),
        )
      )
        byDescription.push(key);
    }
  }
  const matches = [...byName.sort(), ...byDescription.sort()];
  const methods = matches.slice(offset, offset + limit);
  return {
    total: matches.length,
    offset,
    methods,
    ...(includeDescriptions && {
      descriptions: Object.fromEntries(
        methods.map((key) => [key, signatureFor(key).description]),
      ),
    }),
    ...(offset + limit < matches.length && { nextOffset: offset + limit }),
  };
}

function checkProps(props: ICall["props"], fields: Record<string, string>) {
  for (const key of Object.keys(props)) {
    if (
      key.endsWith("?") ||
      !(Object.hasOwn(fields, key) || Object.hasOwn(fields, key + "?"))
    )
      throw new Error("Unknown SDK argument: " + key);
    const value = props[key];
    const type = fields[key] ?? fields[key + "?"];
    if (
      (["string", "boolean", "number"].includes(type) &&
        typeof value !== type) ||
      (type.startsWith("Array<") && !Array.isArray(value)) ||
      ((type === "object" ||
        type.startsWith("Record<") ||
        type.startsWith("{ ")) &&
        (!value || typeof value !== "object" || Array.isArray(value)))
    )
      throw new Error("Invalid SDK argument: " + key);
    if (
      (key === "id" || key.endsWith("Id")) &&
      typeof value === "string" &&
      (!value || /[\\/%?#]/.test(value) || value === "." || value === "..")
    )
      throw new Error("Invalid SDK identifier: " + key);
  }
  for (const key of Object.keys(fields)) {
    if (!key.endsWith("?") && !Object.hasOwn(props, key))
      throw new Error("Missing SDK argument: " + key);
  }
}

export async function callSdkMethod(
  { method, props, dryRun }: ICall,
  headers: Record<string, string>,
  source?: unknown,
) {
  const operation = describe(method);
  if (!operation)
    throw new Error("Unknown server SDK method. Check sdk-methods.");
  const { ref, name, actor, details } = operation;
  if (!details.tool) throw new Error(details.authorization);
  if (details.tool !== "sdk-call" || !details.props)
    throw new Error(
      "Use " +
        details.tool +
        " with its record Permissions and confirmation rules.",
    );
  checkProps(props, details.props);
  // Both the import and callable come from the installed SDK registry.
  // Never resolve an arbitrary module, URL, path, or property chain from input.
  const { api } = await import(ref.serverImportPath);
  if (!api || !Object.hasOwn(api, name) || typeof api[name] !== "function")
    throw new Error("Unavailable SDK method");
  // The effective SDK operation owns its input, including a Startup override.
  // Reject invalid input before resolving a private attachment, even on commit.
  api[name].dataSchema?.parse(props.data);
  if (!headers.Authorization)
    throw new Error("A signed-in user connection is required");
  const options = {
    headers,
    redirect: "error" as const,
    cache: "no-store" as const,
  };
  const sender = await rbacModuleSubjectApi.authenticationMe({ options });
  if (!sender?.authenticated)
    throw new Error("A signed-in user connection is required");
  const args = await sdkFileArguments(props, sdkFilePaths[method] ?? [], {
    id: sender.id,
    options,
    source,
    dryRun,
  });
  if (dryRun)
    return {
      method,
      dryRun,
      validated: "SDK arguments only. The API checks access on execution.",
    };
  let result: unknown;
  if (method === "rbac.subject.authenticationMe") result = sender;
  else if (method === "rbac.subject.hostCacheRevalidate")
    result = await rbacModuleSubjectApi.hostCacheRevalidate({
      authorization: headers.Authorization,
    });
  else if (method === "rbac.subject.diagnosticEvent")
    result = await api[name](args.eventId, { options });
  else if (
    method === "rbac.subject.diagnosticEvents" ||
    method === "rbac.subject.diagnosticSummary"
  )
    result = await api[name](args, { options });
  else if (
    method === "host.page.redirectByUrl" ||
    method === "host.page.resolvePageSeo"
  )
    result = await api[name](args.url);
  else
    result = await api[name]({
      ...args,
      ...(actor && { id: sender.id }),
      options,
    });
  // Key masks help the operator identify a connection in settings. Keep them out of model context.
  if (
    method === "rbac.subject.storeAgentProviderConnections" ||
    method === "rbac.subject.adminAgentProviderConnections"
  ) {
    const { connections } = result as Awaited<
      ReturnType<typeof rbacModuleSubjectApi.storeAgentProviderConnections>
    >;
    return {
      connections: connections.map(
        ({ maskedKey: _mask, ...metadata }) => metadata,
      ),
    };
  }
  if (result instanceof Headers)
    return Object.fromEntries(
      [...result].filter(([key]) =>
        ["content-length", "content-type", "last-modified"].includes(key),
      ),
    );
  if (result instanceof Blob)
    return {
      mimeType: result.type,
      contentBase64: Buffer.from(await result.arrayBuffer()).toString("base64"),
    };
  return result ?? null;
}

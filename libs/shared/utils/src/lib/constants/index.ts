export const AUTHORIZATION_REJECTED_EVENT = "sps-authorization-rejected";

export const TIPTAP_EMPTY_DOC =
  '{"type":"doc","content":[{"type":"paragraph"}]}';

export const publicationImageDirectory =
  "file-storage/dynamic/publication-images";

/** Browser policy for uploaded bytes served as documents from the API origin. */
export const FILE_CONTENT_SECURITY_HEADERS = {
  "content-security-policy": "sandbox",
  "x-content-type-options": "nosniff",
} as const;

export const UUID_VALUE_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const UUID_PATH_SUFFIX_REGEX =
  /\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?=\/?$|\?.*$)/;

export const UUID_PATH_SEGMENT_REGEX =
  /\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?=\/|$)/g;

/**
 * Captures a path up to and including its FIRST UUID segment (group 1) —
 * i.e. the entity base of a nested route. Single source of truth for the UUID
 * shape for callers that need an entity prefix rather than the trailing scope.
 */
export const UUID_PATH_PREFIX_REGEX =
  /(.*\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/;

/**
 * Hono context variable set by the is-authorized middleware when the request
 * carried a valid `X-RBAC-SECRET-KEY` (issue #270). The REST boundary reads it
 * to decide whether a model's `outputSchema` projection applies: the operator
 * secret is the trust boundary the framework already has, and the internal
 * loopback reads that need the full row travel with it.
 */
export const RBAC_PRIVILEGED_CONTEXT_KEY = "rbac.privileged";

/** A route acknowledged a duplicate without executing its mutation. */
export const MUTATION_SKIPPED_CONTEXT_KEY = "mutation.skipped";

/** A POST handler performs a read and must not publish HTTP mutation effects. */
export const READ_ONLY_OPERATION_CONTEXT_KEY = "operation.read-only";

/** Suppress response copying to action logs and observer pipelines without suppressing invalidation. */
export const PRIVATE_RESPONSE_CONTEXT_KEY = "response.private";

export * from "./knowledge";
export * from "./open-router";

export * from "./open-router-models";
export * from "./provider-models";
export * from "./ai-chat-attachments";
export * from "./file-preview";
export * from "./ai-context";

export {
  PRODUCT_TECHNICAL_ATTRIBUTE_SLUGS,
  SINGLE_UNIT_PER_ORDER_MESSAGE,
  STORE_PRODUCT_CREATE_MAX_IMAGES,
} from "./ecommerce";
export { CUSTOMER_WORK_OFFER_CHOICE_REQUIRED } from "./ecommerce";

export * from "./agent";
export * from "./mcp";

export const HOST_SERVICE_REVALIDATION_SECRET_HEADER =
  "X-HOST-REVALIDATION-SECRET";
/**
 * Hono context variable a handler sets to the id of the subject whose tokens
 * it has just revoked, as logout does. The is-authorized middleware reads it
 * once the handler returns and stops answering any token of that subject from
 * its cached decisions, so every one of them is refused at once in this
 * process instead of when those entries expire.
 */
export const RBAC_REVOKED_SUBJECT_CONTEXT_KEY = "rbac.revoked-subject";

export {
  securityEventKinds,
  securityNotificationTopicSlug,
  securityNotificationTemplateSlugs,
} from "./security";

/** Reserved for publication-owned Website Builder records and their links. */
export const publicationPrivateMaterialVariant = "publication-private" as const;

import { Context } from "hono";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { type IService } from "../service";

/** A collection identifies records. Only the exact detail route returns their contents. */
export function recordCollectionMetadata(
  rows: readonly Record<string, unknown>[],
  relation = false,
) {
  return {
    metadataOnly: true,
    data: rows.map(
      ({ id, createdAt, updatedAt, slug, orderIndex, deletedAt }) => ({
        id,
        createdAt,
        updatedAt,
        slug,
        ...(relation ? { orderIndex } : {}),
        ...(deletedAt ? { deletedAt } : {}),
      }),
    ),
  };
}

/** Applies the public wire shape before an entity leaves a route. */
export function applyOutputSchema<DTO>(props: {
  c: Context;
  service: Pick<IService<Record<string, unknown>>, "repository">;
  data: DTO;
}): DTO {
  const config = props.service.repository?.configuration?.repository;
  if (config?.sensitive) {
    props.c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    props.c.header("Cache-Control", "private, no-store");
  }
  const outputSchema = config?.outputSchema;
  if (
    !outputSchema ||
    (!config.sensitive && props.c.get(RBAC_PRIVILEGED_CONTEXT_KEY))
  ) {
    return props.data;
  }

  if (Array.isArray(props.data)) {
    return props.data.map((item) => outputSchema.parse(item)) as DTO;
  }

  if (!props.data || typeof props.data !== "object") {
    return props.data;
  }

  return outputSchema.parse(props.data) as DTO;
}

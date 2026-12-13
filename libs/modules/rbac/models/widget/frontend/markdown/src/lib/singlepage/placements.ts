import type {
  IContentRelation,
  IContentRelationVariant,
} from "@sps/shared-frontend-api";

type IPlacementEndpoints = Pick<
  IContentRelationVariant,
  "parent" | "parentKey" | "childKey" | "source"
>;

export function defaultPlacements(
  relation: IContentRelation,
  endpoints: IPlacementEndpoints,
) {
  const definition = relation.variants.default;
  if (!definition) {
    return [];
  }
  const placements = "parent" in definition ? [definition] : definition;
  return placements.filter(
    ({ parent, parentKey, childKey, source }) =>
      parent === endpoints.parent &&
      parentKey === endpoints.parentKey &&
      childKey === endpoints.childKey &&
      source === endpoints.source,
  );
}

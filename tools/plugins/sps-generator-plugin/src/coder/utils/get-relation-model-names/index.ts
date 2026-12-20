import { util as getNameStyles } from "../get-name-styles";

/** Names are relative to the relation owner, so two Widget models stay distinct. */
export function util(props: {
  ownerModule: string;
  module: string;
  name: string;
}) {
  return getNameStyles({
    name:
      props.module === props.ownerModule
        ? props.name
        : `${props.module}-module-${props.name}`,
  });
}

export function relationIdColumns(
  left: ReturnType<typeof util>,
  right: ReturnType<typeof util>,
): [string, string] {
  const distinct = ([first, second]: [string, string]) =>
    first !== second &&
    Buffer.byteLength(first, "utf8") <= 63 &&
    Buffer.byteLength(second, "utf8") <= 63;

  const abbreviated: [string, string] = [
    `${left.snakeCased.baseCutted}_id`,
    `${right.snakeCased.baseCutted}_id`,
  ];
  if (distinct(abbreviated)) return abbreviated;

  // PostgreSQL truncates identifiers past 63 bytes. Prefer the descriptive
  // owner-qualified names whenever they fit; otherwise the endpoint roles
  // remain physically distinct, with the original TypeScript property names.
  const full: [string, string] = [
    `${left.snakeCased.base}_id`,
    `${right.snakeCased.base}_id`,
  ];
  return distinct(full) ? full : ["left_id", "right_id"];
}

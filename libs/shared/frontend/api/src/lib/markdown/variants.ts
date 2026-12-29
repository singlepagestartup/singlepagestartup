import type {
  IContentModel,
  IContentModelVariant,
  IContentRecord,
  IContentRelation,
  IContentRelationVariant,
  IContentRenderer,
  IContentView,
} from "./interface";

export interface IMarkdownModelOverride extends Partial<
  Omit<IContentModel, "variants">
> {
  variants?: Readonly<Record<string, IContentModelVariant | false>>;
}

export interface IMarkdownRelationOverride extends Partial<
  Omit<IContentRelation, "variants" | "nodes">
> {
  variants?: Readonly<
    Record<
      string,
      IContentRelationVariant | readonly IContentRelationVariant[] | false
    >
  >;
  nodes?: Readonly<Record<string, IContentModelVariant | false>>;
}

export const nonPublicMarkdownModel: IContentModel = Object.freeze({
  variants: Object.freeze({}),
});

export const nonPublicMarkdownRelation: IContentRelation = Object.freeze({
  variants: Object.freeze({}),
});

export function isPublicContentVariant(variant: string): boolean {
  return (
    !/^(?:find|find-by-id|loading|count)$/i.test(variant) &&
    !/(?:^|[-_])(?:hidden|draft|noindex|private|admin|restricted|session|secret)(?:$|[-_])/i.test(
      variant,
    )
  );
}

function isVisible(row: IContentRecord): boolean {
  return (
    (row.deletedAt === undefined || row.deletedAt === null) &&
    isPublicContentVariant(row.variant) &&
    row.hidden !== true &&
    row.draft !== true &&
    row.noindex !== true &&
    row.private !== true &&
    row.published !== false
  );
}

export function isPublicContentRecord(
  row: IContentRecord,
  variants: readonly string[],
): boolean {
  return variants.includes(row.variant) && isVisible(row);
}

export function contentVariant(
  row: IContentRecord,
  variants: IContentModel["variants"],
) {
  if (!Object.hasOwn(variants, row.variant) || !isVisible(row)) {
    return undefined;
  }
  const variant = variants[row.variant];
  if (!variant.visible || variant.visible(row)) {
    return variant;
  }
  return undefined;
}

export function contentFields(
  variant: IContentModelVariant,
  view: string | undefined,
): IContentView | undefined {
  if (!view) {
    return variant.fields;
  }
  if (view === "card" || view === "link") {
    return variant[view];
  }
  if (variant.views && Object.hasOwn(variant.views, view)) {
    return variant.views[view];
  }
  return undefined;
}

function attachRenderer<T extends { render?: IContentRenderer }>(
  policy: T,
  inherited: IContentRenderer | undefined,
  override: IContentRenderer | undefined,
  policyOverridden: boolean,
): T {
  const render = policyOverridden
    ? (policy.render ?? override ?? inherited)
    : (override ?? policy.render ?? inherited);
  return render ? { ...policy, render } : policy;
}

function own<T>(
  values: Readonly<Record<string, T>> | undefined,
  key: string,
): T | undefined {
  return values && Object.hasOwn(values, key) ? values[key] : undefined;
}

interface IRendererSelection {
  inherited?: IContentRenderer;
  override?: IContentRenderer;
}

function attachModelRenderers(
  policy: IContentModelVariant,
  key: string,
  policies: IMarkdownModelOverride["variants"],
  select: (key: string) => IRendererSelection,
): IContentModelVariant {
  const policyOverridden = !!own(policies, key);
  const bind = <T extends { render?: IContentRenderer }>(
    entry: T,
    name: string,
  ) => {
    const { inherited, override } = select(name);
    return attachRenderer(entry, inherited, override, policyOverridden);
  };
  const bindView = (view: IContentView, name: string) => {
    if (!isPublicContentVariant(name) || own(policies, name) === false) {
      return undefined;
    }
    return bind(view, name);
  };
  return {
    ...bind(policy, key),
    ...(policy.card && { card: bindView(policy.card, "card") }),
    ...(policy.link && { link: bindView(policy.link, "link") }),
    ...(policy.views && {
      views: Object.fromEntries(
        Object.entries(policy.views).flatMap(([name, view]) => {
          const registered = bindView(view, name);
          return registered ? [[name, registered]] : [];
        }),
      ),
    }),
  };
}

function mergeVariants<T>(
  base: Readonly<Record<string, T>> | undefined,
  overrides: Readonly<Record<string, T | false>> | undefined,
): Readonly<Record<string, T>> {
  const enabled: Array<[string, T]> = [];
  for (const [key, variant] of Object.entries({ ...base, ...overrides })) {
    if (variant !== false && isPublicContentVariant(key)) {
      enabled.push([key, variant]);
    }
  }
  return Object.fromEntries(enabled);
}

export function inheritMarkdownVariants<T>(
  variants: readonly string[],
  fallback: T,
  overrides?: Readonly<Record<string, T | false>>,
): Readonly<Record<string, T>> {
  const inherited = Object.fromEntries(variants.map((key) => [key, fallback]));
  return mergeVariants(inherited, overrides);
}

export function defineMarkdownModel(
  base: IContentModel,
  startup?: IMarkdownModelOverride,
): IContentModel {
  const variants = mergeVariants(base.variants, startup?.variants);
  return {
    ...base,
    ...startup,
    ...(startup?.renderers && {
      renderers: { ...base.renderers, ...startup.renderers },
    }),
    variants: Object.fromEntries(
      Object.entries(variants).map(([key, variant]) => [
        key,
        attachModelRenderers(variant, key, startup?.variants, (name) => ({
          inherited: own(base.renderers, name),
          override: own(startup?.renderers, name),
        })),
      ]),
    ),
  };
}

export function defineMarkdownRelation(
  base: IContentRelation,
  startup?: IMarkdownRelationOverride,
): IContentRelation {
  const variants = mergeVariants(base.variants, startup?.variants);
  const nodes = mergeVariants(base.nodes, startup?.nodes);
  return {
    ...base,
    ...startup,
    ...(startup?.renderers && {
      renderers: { ...base.renderers, ...startup.renderers },
    }),
    variants: Object.fromEntries(
      Object.entries(variants).map(([key, variant]) => {
        const apply = (placement: IContentRelationVariant) =>
          attachRenderer(
            placement,
            own(base.renderers, key),
            own(startup?.renderers, key),
            !!own(startup?.variants, key),
          );
        return [key, "parent" in variant ? apply(variant) : variant.map(apply)];
      }),
    ),
    nodes: Object.fromEntries(
      Object.entries(nodes).map(([key, node]) => [
        key,
        attachModelRenderers(node, key, startup?.nodes, (name) => {
          // A shared registration renders the placement when both use this key.
          if (
            own(base.variants, name) ||
            own(startup?.variants, name) !== undefined
          ) {
            return {};
          }
          return {
            inherited: own(base.renderers, name),
            override: own(startup?.renderers, name),
          };
        }),
      ]),
    ),
  };
}

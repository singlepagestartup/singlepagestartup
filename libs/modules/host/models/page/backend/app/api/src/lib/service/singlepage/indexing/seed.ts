import { isDeepStrictEqual } from "node:util";
import type { ISeedResult } from "@sps/shared-backend-api";
import {
  renderMarkdownHidden,
  type IContentRecord,
} from "@sps/shared-frontend-api";
import {
  contentVariant,
  isPublicContentRecord,
  type IContentPolicy,
} from "@sps/shared-frontend-api/markdown";
import { isSeoIndexablePage } from "@sps/shared-utils";

interface IEntry {
  old?: IContentRecord;
  new: IContentRecord;
}

/** Resolve the changed records back to the public Pages that use them. */
export class SeededPages {
  private readonly rows = new Map<string, Map<string, IEntry>>();
  private readonly affected = new Set<IEntry>();
  private readonly parents = new Map<IEntry, Set<IEntry>>();

  constructor(
    private readonly policy: IContentPolicy,
    results: ISeedResult[],
  ) {
    for (const result of results) {
      const source = `${result.module}/${result.type}s/${result.name}`;
      const records = this.rows.get(source) ?? new Map<string, IEntry>();
      for (const entry of result.seeds) {
        if (typeof entry.new?.id === "string") records.set(entry.new.id, entry);
      }
      this.rows.set(source, records);
    }
  }

  private changed(entry: IEntry, fields: string[]) {
    const { old, new: row } = entry;
    return (
      !old || fields.some((field) => !isDeepStrictEqual(old[field], row[field]))
    );
  }

  private entries(source: string) {
    return this.rows.get(source)?.values() ?? [];
  }

  private entry(source: string, id: unknown) {
    return typeof id === "string" ? this.rows.get(source)?.get(id) : undefined;
  }

  private link(parent: IEntry, child: IEntry) {
    const parents = this.parents.get(child) ?? new Set<IEntry>();
    parents.add(parent);
    this.parents.set(child, parents);
  }

  private placements() {
    for (const [source, definition] of this.policy.sources) {
      for (const entry of this.entries(source)) {
        if (
          !contentVariant(entry.new, definition.variants) &&
          !(entry.old && contentVariant(entry.old, definition.variants))
        )
          continue;
        if (
          this.changed(entry, [
            "variant",
            "slug",
            "title",
            "subtitle",
            "shortDescription",
            "description",
            "metadata",
            "url",
            "anchor",
            "alt",
            "published",
            "hidden",
            "noindex",
          ])
        )
          this.affected.add(entry);
      }

      for (const edge of definition.edges) {
        for (const relation of this.entries(edge.relation)) {
          // A move or a newly hidden placement also changes the previous parent.
          for (const row of [relation.new, relation.old]) {
            if (!row || !isPublicContentRecord(row, [...edge.variants.keys()]))
              continue;
            const parent = this.entry(source, row[edge.parentKey]);
            if (!parent || !contentVariant(parent.new, definition.variants))
              continue;
            for (const placement of edge.variants.get(row.variant) ?? []) {
              if (
                placement.render === renderMarkdownHidden ||
                (placement.parentVariants &&
                  !placement.parentVariants.includes(parent.new.variant))
              )
                continue;
              const target =
                typeof placement.source === "string"
                  ? placement.source
                  : placement.source(row);
              const model = target && this.policy.sources.get(target);
              if (!target || !model) continue;
              const child = this.entry(target, row[placement.childKey]);
              if (
                child &&
                !contentVariant(child.new, model.variants) &&
                !(child.old && contentVariant(child.old, model.variants))
              )
                continue;
              if (
                this.changed(relation, [
                  edge.parentKey,
                  placement.childKey,
                  "variant",
                  "orderIndex",
                  "externalModule",
                ])
              )
                this.affected.add(parent);
              if (child && row === relation.new) this.link(parent, child);
            }
          }
        }
      }
    }
  }

  /** Some public fields are read by a projection rather than a widget placement. */
  private projected(
    relation: string,
    parentSource: string,
    parentKey: string,
    childSource: string,
    childKey: string,
  ) {
    for (const link of this.entries(relation)) {
      for (const row of [link.new, link.old]) {
        if (!row || row.variant !== "default") continue;
        const parent = this.entry(parentSource, row[parentKey]);
        if (!parent || !isSeoIndexablePage(parent.new)) continue;
        const child = this.entry(childSource, row[childKey]);
        if (child && row === link.new) this.link(parent, child);
        if (this.changed(link, [parentKey, childKey, "variant", "orderIndex"]))
          this.affected.add(parent);
      }
    }
  }

  private projections() {
    const metadata = "host/models/metadata";
    for (const entry of this.entries(metadata)) {
      if (
        this.changed(entry, [
          "title",
          "description",
          "opengraphTitle",
          "opengraphDescription",
        ])
      )
        this.affected.add(entry);
    }
    this.projected(
      "host/relations/pages-to-metadata",
      "host/models/page",
      "pageId",
      metadata,
      "metadataId",
    );

    const product = "ecommerce/models/product";
    if (!this.policy.sources.has(product)) return;
    const attribute = "ecommerce/models/attribute";
    const key = "ecommerce/models/attribute-key";
    const offer = "ecommerce/relations/stores-to-products";
    for (const entry of this.entries(attribute)) {
      if (
        entry.new.variant === "default" &&
        this.changed(entry, [
          "variant",
          "number",
          "string",
          "boolean",
          "date",
          "datetime",
        ])
      )
        this.affected.add(entry);
    }
    for (const entry of this.entries(key)) {
      if (
        this.changed(entry, [
          "variant",
          "title",
          "slug",
          "field",
          "type",
          "prefix",
          "suffix",
        ])
      )
        this.affected.add(entry);
    }
    this.projected(
      "ecommerce/relations/attribute-keys-to-attributes",
      attribute,
      "attributeId",
      key,
      "attributeKeyId",
    );
    this.projected(
      "ecommerce/relations/products-to-attributes",
      product,
      "productId",
      attribute,
      "attributeId",
    );
    this.projected(
      "ecommerce/relations/stores-to-products-to-attributes",
      offer,
      "storesToProductsId",
      attribute,
      "attributeId",
    );
    for (const entry of this.entries(offer)) {
      for (const row of [entry.new, entry.old]) {
        if (!row || row.variant !== "default") continue;
        const item = this.entry(product, row.productId);
        if (!item || !isSeoIndexablePage(item.new)) continue;
        if (row === entry.new) this.link(item, entry);
        if (this.changed(entry, ["productId", "storeId", "sku", "variant"]))
          this.affected.add(item);
      }
    }
  }

  paths() {
    this.placements();
    this.projections();
    // Set iteration visits added parents once, including shared widgets and cycles.
    for (const item of this.affected) {
      for (const parent of this.parents.get(item) ?? [])
        this.affected.add(parent);
    }

    const paths = new Set<string>();
    for (const page of this.entries("host/models/page")) {
      const { url, variant } = page.new;
      if (typeof url !== "string" || !isSeoIndexablePage({ variant })) continue;
      if (!url.includes("[")) {
        if (this.affected.has(page)) paths.add(url);
        continue;
      }
      const match =
        /^(?:[^[]*\/)\[([a-z][a-z0-9-]*\.[a-z][a-z0-9-]*)\.(slug|id)\](?:\/[^[]*)?$/.exec(
          url,
        );
      if (!match) continue;
      const source = this.policy.routeSources.get(match[1]);
      const model = source && this.policy.sources.get(source);
      if (!source || !model) continue;
      for (const record of this.entries(source)) {
        if (!this.affected.has(page) && !this.affected.has(record)) continue;
        if (!contentVariant(record.new, model.variants)) continue;
        const value = record.new[match[2]];
        if (typeof value === "string" && value)
          paths.add(
            url.replace(`[${match[1]}.${match[2]}]`, encodeURIComponent(value)),
          );
      }
    }
    return [...paths].map((url) => ({ url }));
  }
}

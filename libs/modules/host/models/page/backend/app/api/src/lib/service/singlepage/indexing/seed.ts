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
import { extractRouteParams, isSeoIndexablePage } from "@sps/shared-utils";
import type { IPageUrl } from "@sps/host/models/page/sdk/model";

interface IPageChange {
  pageId: string;
  mask: string;
  // A change to the Page itself covers every public instance of that Page.
  match?: Record<string, string[]>;
}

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

  changes() {
    this.placements();
    this.projections();
    // Set iteration visits added parents once, including shared widgets and cycles.
    for (const item of this.affected) {
      for (const parent of this.parents.get(item) ?? [])
        this.affected.add(parent);
    }

    const changes: IPageChange[] = [];
    for (const page of this.entries("host/models/page")) {
      const { id, url, variant } = page.new;
      if (typeof url !== "string" || !isSeoIndexablePage({ variant })) continue;
      if (this.affected.has(page)) {
        changes.push({ pageId: id, mask: url });
        continue;
      }
      const match: Record<string, string[]> = {};
      for (const segment of url.split("/")) {
        const token = /^\[([^\[\]]+)\.(slug|id)\]$/.exec(segment);
        if (!token) continue;
        const source = this.policy.routeSources.get(token[1]);
        const model = source && this.policy.sources.get(source);
        if (!source || !model) continue;
        const values = new Set<string>();
        for (const record of this.entries(source)) {
          if (
            !this.affected.has(record) ||
            !contentVariant(record.new, model.variants)
          )
            continue;
          const value = record.new[token[2]];
          if (typeof value === "string" && value) values.add(value);
        }
        if (values.size) match[segment.slice(1, -1)] = [...values];
      }
      if (Object.keys(match).length)
        changes.push({ pageId: id, mask: url, match });
    }
    return changes;
  }

  /** Filter concrete Page.urls() rows. Never synthesize a route from seed data. */
  static select(pages: IPageUrl[], changes: IPageChange[]) {
    const byPage = new Map<string, Array<(url: string) => boolean>>();
    for (const { pageId, mask, match } of changes) {
      const tests = byPage.get(pageId) ?? [];
      const fields = Object.entries(match ?? {}).map(
        ([name, values]) => [name, new Set(values)] as const,
      );
      tests.push((url) => {
        try {
          const params = extractRouteParams({ url, mask });
          return (
            !match ||
            fields.some(
              ([name, values]) =>
                Object.hasOwn(params, name) &&
                values.has(decodeURIComponent(params[name])),
            )
          );
        } catch {
          return false;
        }
      });
      byPage.set(pageId, tests);
    }
    return pages.filter(({ pageId, url }) =>
      byPage.get(pageId)?.some((test) => test(url)),
    );
  }
}

import { isPublicMarkdownImageSource, safeHref } from "./destinations";
import type { IPageContentBlock } from "./interface";

interface IOutputBudget {
  textNodes: number;
  characters: number;
}

function assertDepth(depth: number) {
  if (depth > 32) {
    throw new Error("Public page Markdown exceeds the depth limit");
  }
}

function blockLength(block: IPageContentBlock) {
  if (block.type === "list") {
    return 0;
  }
  if (block.type === "image") {
    return block.src.length + block.alt.length;
  }
  return block.text.length + (block.type === "link" ? block.href.length : 0);
}

/** Validate renderer output and track which route placements survive composition. */
export class MarkdownOutput {
  private readonly approved = new WeakSet<IPageContentBlock>();
  private readonly routes = new WeakMap<IPageContentBlock, Set<string>>();
  private readonly rendered = { textNodes: 0, characters: 0 };

  constructor(private readonly limits: IOutputBudget) {}

  private charge(budget: IOutputBudget, characters = 0) {
    budget.textNodes += 1;
    budget.characters += characters;
    if (
      budget.textNodes > this.limits.textNodes ||
      budget.characters > this.limits.characters
    ) {
      throw new Error("Public page content exceeds the text limit");
    }
  }

  blocks(blocks: readonly IPageContentBlock[], depth = 0): IPageContentBlock[] {
    assertDepth(depth);
    if (!Array.isArray(blocks)) {
      throw new Error("Invalid public page Markdown blocks");
    }
    if (blocks.length > this.limits.textNodes) {
      throw new Error("Public page content exceeds the text limit");
    }
    const result: IPageContentBlock[] = [];
    for (const block of blocks as readonly IPageContentBlock[]) {
      if (this.approved.has(block)) {
        result.push(block);
        continue;
      }
      const approved = this.readBlock(block, depth);
      this.charge(this.rendered, approved ? blockLength(approved) : 0);
      if (approved) {
        this.approved.add(approved);
        result.push(Object.freeze(approved));
      }
    }
    return result;
  }

  private readBlock(
    block: IPageContentBlock,
    depth: number,
  ): IPageContentBlock | undefined {
    if (!block || typeof block !== "object") {
      return undefined;
    }
    if (block.type === "list") {
      if (!Array.isArray(block.items) || typeof block.ordered !== "boolean") {
        return undefined;
      }
      const items: IPageContentBlock[][] = [];
      for (const item of block.items) {
        this.charge(this.rendered);
        const children = this.blocks(item, depth + 1);
        if (children.length) {
          Object.freeze(children);
          items.push(children);
        }
      }
      Object.freeze(items);
      if (items.length) {
        return { type: "list", ordered: block.ordered, items };
      }
      return undefined;
    }
    if (block.type === "image") {
      if (
        typeof block.src === "string" &&
        typeof block.alt === "string" &&
        isPublicMarkdownImageSource(block.src)
      ) {
        return { type: "image", src: block.src, alt: block.alt };
      }
      return undefined;
    }
    if (typeof block.text !== "string" || !block.text.trim()) {
      return undefined;
    }
    if (block.type === "paragraph") {
      return { type: "paragraph", text: block.text };
    }
    if (
      block.type === "heading" &&
      Number.isInteger(block.level) &&
      block.level >= 1 &&
      block.level <= 6
    ) {
      return { type: "heading", level: block.level, text: block.text };
    }
    if (block.type === "link" && safeHref(block.href)) {
      return { type: "link", text: block.text, href: block.href };
    }
    return undefined;
  }

  markRoute(key: string, blocks: readonly IPageContentBlock[]) {
    for (const block of blocks) {
      const routes = this.routes.get(block) ?? new Set<string>();
      routes.add(key);
      this.routes.set(block, routes);
    }
  }

  publishedRoutes(
    body: readonly IPageContentBlock[],
    chrome: readonly IPageContentBlock[],
  ): ReadonlySet<string> {
    const budget = { textNodes: 0, characters: 0 };
    const routes = new Set<string>();
    const walk = (
      blocks: readonly IPageContentBlock[],
      publish: boolean,
      depth = 0,
    ) => {
      assertDepth(depth);
      for (const block of blocks) {
        this.charge(budget, blockLength(block));
        if (publish) {
          for (const route of this.routes.get(block) ?? []) {
            routes.add(route);
          }
        }
        if (block.type === "list") {
          for (const item of block.items) {
            this.charge(budget);
            walk(item, publish, depth + 1);
          }
        }
      }
    };
    walk(body, true);
    walk(chrome, false);
    return routes;
  }
}

import { UUID_VALUE_REGEX } from "@sps/shared-utils";

export interface IEditorRecord {
  module: string;
  kind: "model" | "relation";
  name: string;
  id: string;
  variant: string;
}

export interface IEditorTarget extends IEditorRecord {
  node: HTMLElement;
  box: HTMLElement;
}

export interface IEditorChoice extends IEditorTarget {
  label: string;
  depth: number;
  group: "branch" | "parents" | "page";
  instance: number;
  repeated: boolean;
}

const wrapper = "[data-model],[data-relation],[data-module][data-id]";
const ignored =
  ".prose,[contenteditable=true],[data-editor-ignore],[data-variant=admin],[data-variant^=admin-v2]";

function visibleBox(node: HTMLElement, hit?: Element): HTMLElement | undefined {
  if (node.hidden || node.classList.contains("sr-only")) return;
  const style = getComputedStyle(node);
  if (style.visibility === "hidden" || style.display === "none") return;
  if (style.display !== "contents") {
    const rect = node.getBoundingClientRect();
    if (rect.width && rect.height) return node;
  }
  // Fixed descendants (such as the consultation button) can be the only
  // visible part of a placement whose own box has zero height.
  for (const child of node.children) {
    if (
      !(child instanceof HTMLElement) ||
      (hit && hit !== node && !child.contains(hit))
    )
      continue;
    const box = visibleBox(child, hit);
    if (box) return box;
  }
  return undefined;
}

function read(node: HTMLElement, hit?: Element): IEditorTarget | undefined {
  const { module, model, relation, id, variant } = node.dataset;
  if (
    !module?.trim() ||
    !variant?.trim() ||
    !id ||
    !UUID_VALUE_REGEX.test(id) ||
    (model !== undefined) === (relation !== undefined)
  )
    return;
  const name = model ?? relation;
  if (
    !name?.trim() ||
    node.closest("[hidden],[inert]") ||
    // Radix temporarily hides the background from assistive technology while the sheet is open.
    node
      .closest("[aria-hidden=true]:not([data-aria-hidden=true])")
      ?.closest(wrapper)
  )
    return;
  const box = visibleBox(node, hit);
  if (!box) return;
  return {
    node,
    box,
    id,
    module,
    name,
    kind: model ? "model" : "relation",
    variant,
  };
}

/** A malformed inner wrapper must never redirect an edit to its parent. */
export function editorTarget(root: HTMLElement, hit: EventTarget | null) {
  if (!(hit instanceof Element) || !root.contains(hit)) return;
  const boundary = hit.closest(ignored);
  const node = (boundary?.parentElement ?? hit).closest<HTMLElement>(wrapper);
  if (!node || !root.contains(node) || node.closest(ignored)) return;
  if (hit instanceof HTMLInputElement && hit.classList.contains("sr-only")) {
    const label = hit.labels?.[0];
    return read(node, label && node.contains(label) ? label : undefined);
  }
  return read(node, hit);
}

export function currentTarget(root: HTMLElement, target: IEditorTarget) {
  if (
    !root.isConnected ||
    !root.contains(target.node) ||
    target.node.closest(ignored)
  )
    return false;
  const value = read(target.node, target.box);
  return (
    value?.id === target.id &&
    value.module === target.module &&
    value.kind === target.kind &&
    value.name === target.name &&
    value.variant === target.variant &&
    value.box === target.box
  );
}

/** Preserve separate placements, including repeated instances of one record. */
export function editorChoices(root: HTMLElement, source?: IEditorTarget) {
  const branch: IEditorChoice[] = [];
  const parents: IEditorChoice[] = [];
  const others: IEditorChoice[] = [];
  const depths = new Map<Element, number>();
  const nodes = root.querySelectorAll<HTMLElement>(wrapper);
  const instances = new Map<string, IEditorChoice>();
  nodes.forEach((node) => {
    if (node.closest(ignored)) return;
    const containsSource = source && node.contains(source.node);
    const target = read(node, containsSource ? source.box : undefined);
    if (!target) return;
    const parent = node.parentElement?.closest(wrapper);
    const group = source?.node.contains(node)
      ? "branch"
      : containsSource
        ? "parents"
        : "page";
    const depth =
      parent && node !== source?.node ? (depths.get(parent) ?? -1) + 1 : 0;
    depths.set(node, depth);
    const content = target.box;
    const label = (
      content.getAttribute("aria-label") ||
      content.querySelector("h1,h2,h3,label")?.textContent ||
      content.getAttribute("alt") ||
      content.innerText ||
      content.textContent ||
      content.querySelector("img[alt]")?.getAttribute("alt") ||
      ""
    )
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 72);
    const key = [target.module, target.kind, target.name, target.id].join("/");
    const previous = instances.get(key);
    if (previous) previous.repeated = true;
    const choice: IEditorChoice = {
      ...target,
      label,
      depth,
      group,
      instance: (previous?.instance ?? 0) + 1,
      repeated: !!previous,
    };
    instances.set(key, choice);
    if (group === "branch") branch.push(choice);
    else if (group === "parents") parents.push(choice);
    else others.push(choice);
  });
  return [...branch, ...parents.reverse(), ...others];
}

/** @jest-environment jsdom */
/**
 * BDD Suite: server-rendered editor targets.
 * Given public components with several visible parts or reused IDs,
 * when a user reaches them through the list, keyboard or pointer,
 * then selection preserves the exact owner and visible part.
 */
import { editorChoices, editorTarget, currentTarget } from "./index";

const id = "aabbccdd-1111-2222-3333-0123456789ab";
const link = "ccccdddd-1111-2222-3333-0123456789ab";
beforeEach(() => {
  jest
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(10, 60, 220, 48));
});
afterEach(() => {
  document.body.replaceChildren();
  jest.restoreAllMocks();
});
it("anchors a contents wrapper on the label instead of the visually hidden radio and honours hits on the preview", () => {
  const root = document.body;
  root.innerHTML = `
 <div style="display:contents" data-module="website-builder" data-relation="widgets-to-features" data-id="${link}" data-variant="default">
   <div style="display:contents" data-module="website-builder" data-model="feature" data-id="${id}" data-variant="preview">
    <input id="feature" class="peer sr-only" type="radio" />
    <label for="feature">Pricing</label>
    <div><span>Preview</span></div>
   </div>
 </div>`;
  const label = root.querySelector("label");
  const input = root.querySelector("input");
  const preview = root.querySelector("span")!;
  const choices = editorChoices(root);
  expect(choices.map((choice) => [choice.id, choice.label])).toEqual([
    [link, "Pricing"],
    [id, "Pricing"],
  ]);
  expect(editorTarget(root, input)?.box).toBe(label);
  const current = editorTarget(root, preview)!;
  expect(current.box).toBe(preview.parentElement);
  expect(
    editorChoices(root, current).map((choice) => choice.box === current.box),
  ).toEqual([true, true]);
  const ancestor = current.node.parentElement!;
  ancestor.setAttribute("aria-hidden", "true");
  ancestor.setAttribute("data-aria-hidden", "true");
  expect(currentTarget(root, current)).toBe(true);
  ancestor.removeAttribute("data-aria-hidden");
  expect(currentTarget(root, current)).toBe(false);
  ancestor.removeAttribute("aria-hidden");
  current.node.remove();
  expect(currentTarget(root, current)).toBe(false);
});
it("ignores hidden branches, admin forms and embedded rich text metadata", () => {
  const root = document.body;
  const row = `<div data-module="crm" data-model="form" data-id="${id}" data-variant="default">Private</div>`;
  root.innerHTML = `<div hidden>${row}</div><div class="prose">${row}</div><div data-variant="admin-v2-form">${row}</div>`;
  expect(editorChoices(root)).toEqual([]);
  expect(editorTarget(root, root.querySelector(".prose div"))).toBeUndefined();
});

it("keeps a second cover in its own card even when both covers use the same file", () => {
  const root = document.body;
  const placement = "01234567-1111-2222-3333-0123456789ab";
  root.innerHTML = [link, placement]
    .map(
      (row) => `
    <article data-module="blog" data-model="article" data-variant="card" data-id="${id}">
      <h3>Title</h3>
      <span class="prose">Subtitle</span>
      <div data-module="blog" data-relation="articles-to-file-storage-module-files" data-id="${row}" data-variant="default">
        <img data-module="file-storage" data-model="file" data-id="${id}" data-variant="default" alt="Cover" />
      </div>
    </article>`,
    )
    .join("");
  const article = editorTarget(root, root.querySelectorAll(".prose")[1]);
  const choices = editorChoices(root, article);
  expect(
    choices
      .filter((choice) => choice.group === "branch")
      .map(({ name, id, depth }) => [name, id, depth]),
  ).toEqual([
    ["article", id, 0],
    ["articles-to-file-storage-module-files", placement, 1],
    ["file", id, 2],
  ]);
  expect(choices[2]).toMatchObject({
    instance: 2,
    repeated: true,
    label: "Cover",
  });
  expect(
    editorChoices(root, choices[2])
      .filter((choice) => choice.group === "parents")
      .map((choice) => choice.id),
  ).toEqual([placement, id]);
});

it("keeps a zero-height placement selectable through its fixed button", () => {
  const root = document.body;
  root.innerHTML = `
    <div data-module="host" data-relation="widgets-to-external-widgets" data-id="${link}" data-variant="default">
      <div data-module="website-builder" data-model="widget" data-id="${id}" data-variant="content-consultant">
        <button style="position:fixed">Consultation</button>
      </div>
    </div>`;
  jest
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      return this.tagName === "BUTTON"
        ? new DOMRect(10, 60, 220, 48)
        : new DOMRect(0, 0, 500, 0);
    });
  const button = root.querySelector("button")!;
  const target = editorTarget(root, button)!;
  expect(target.box).toBe(button);
  expect(editorChoices(root, target).map(({ id }) => id)).toEqual([id, link]);
  button.remove();
  expect(currentTarget(root, target)).toBe(false);
});

it.each(["data-variant", "data-module", "data-id", "data-model"])(
  "does not redirect a click to the parent when the child lacks %s",
  (attribute) => {
    const root = document.body;
    root.innerHTML = `
      <div data-module="crm" data-relation="steps-to-inputs" data-id="${link}" data-variant="default">
        <input data-module="crm" data-model="input" data-id="${id}" data-variant="text-default" />
      </div>`;
    const child = root.querySelector("input")!;
    const original = editorTarget(root, child)!;
    child.removeAttribute(attribute);
    expect(currentTarget(root, original)).toBe(false);
    expect(editorTarget(root, child)).toBeUndefined();
    expect(editorChoices(root).map(({ id }) => id)).toEqual([link]);
  },
);

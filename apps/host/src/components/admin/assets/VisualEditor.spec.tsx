/** @jest-environment jsdom */
/**
 * BDD Suite: selecting a public record from the Host dashboard.
 * Given nested wrappers on a server-rendered page,
 * when an administrator picks one placement, edits or dismisses it,
 * then the form receives that record and only the server view refreshes.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { IEditorActions } from "@sps/shared-frontend-components/singlepage/admin-v2/visual-editor/interface";
import { Component } from "./VisualEditor";
import { editorForm } from "../../admin-v2/relations/editor";

const mockRouter = { refresh: jest.fn() };
jest.mock("next/navigation", () => ({ useRouter: () => mockRouter }));
jest.mock("sonner", () => ({ toast: { success: jest.fn() } }));
jest.mock("../../admin-v2/relations/bindings", () => {
  const { modelForm, relationForm, relationTable } = jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/table/relations",
  );
  const Fields = () => null;
  const model = modelForm(Fields);
  const relation = relationTable(Fields, { renderForm: relationForm(Fields) });
  return {
    adminModules: {
      "website-builder": {
        modelForms: { button: model },
        relationBindings: { "buttons-arrays-to-buttons": relation },
      },
      crm: { modelForms: { input: model }, relationBindings: {} },
      blog: {
        modelForms: { article: model },
        relationBindings: {
          "widgets-to-articles": relation,
          "articles-to-file-storage-module-files": relation,
        },
      },
      "file-storage": { modelForms: { file: model }, relationBindings: {} },
      startup: {
        modelForms: {
          custom: model,
          history: modelForm(Fields, { readOnly: true }),
        },
        relationBindings: {
          locked: { ...relation, editable: false },
          reports: relationTable(Fields),
        },
      },
    },
  };
});
jest.mock("./EditorForm", () => ({
  Component: ({
    record,
    onSaved,
    onDeleted,
    onPending,
  }: IEditorActions & { onPending: (value: boolean) => void }) => (
    <div>
      {record.module}/{record.kind}/{record.name}/{record.id}
      <button onClick={onSaved}>Saved</button>
      <button onClick={onDeleted}>Deleted</button>
      <button onClick={() => onPending(true)}>Saving</button>
    </div>
  ),
}));

const id = "aabbccdd-1111-2222-3333-0123456789ab";
const link = "ccccdddd-1111-2222-3333-0123456789ab";
const other = "aaaabbbb-1111-2222-3333-0123456789ab";
const exit = jest.fn();
const onClick = jest.fn();
const trigger = () =>
  screen.getByRole("button", { name: /^Choose a model or relation/ });
const edit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
function page(language = "en") {
  const view = render(
    <div data-sps-page="">
      <section
        data-module="blog"
        data-relation="widgets-to-articles"
        data-variant="default"
        data-id={link}
        aria-label="Article placement"
      >
        <article
          data-module="blog"
          data-model="article"
          data-variant="card"
          data-id={id}
        >
          <div
            data-module="blog"
            data-relation="articles-to-file-storage-module-files"
            data-variant="default"
            data-id={other}
          >
            <div
              data-module="file-storage"
              data-model="file"
              data-variant="default"
              data-id={link}
            >
              <img alt="Cover" />
            </div>
          </div>
          <h3>Blog article</h3>
          <p>Subtitle</p>
        </article>
      </section>
      <section
        data-module="website-builder"
        data-relation="buttons-arrays-to-buttons"
        data-variant="default"
        data-id={link}
        aria-label="Placement"
      >
        <a
          href="#open"
          data-module="website-builder"
          data-model="button"
          data-variant="default"
          data-id={id}
          onClick={onClick}
        >
          Buy
        </a>
      </section>
      <section
        data-module="website-builder"
        data-relation="buttons-arrays-to-buttons"
        data-variant="default"
        data-id={other}
      >
        <a
          href="#open"
          data-module="website-builder"
          data-model="button"
          data-variant="default"
          data-id={id}
        >
          Again
        </a>
      </section>
      <div
        data-module="crm"
        data-model="form"
        data-variant="default"
        data-id={other}
      >
        <button
          data-module="unknown"
          data-model="button"
          data-variant="default"
          data-id={id}
        >
          Unsupported
        </button>
        <input
          aria-label="Question"
          data-module="crm"
          data-model="input"
          data-variant="default"
          data-id={id}
        />
        <button
          data-module="crm"
          data-model="step"
          data-variant="default"
          data-id=""
        >
          Missing
        </button>
      </div>
    </div>,
  );
  const editor = render(<Component language={language} onExit={exit} />);
  return { view, editor };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .spyOn(document.documentElement, "clientWidth", "get")
    .mockReturnValue(980);
  Object.assign(globalThis, {
    ResizeObserver: class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  });
  HTMLElement.prototype.scrollIntoView = jest.fn();
  jest
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(10, 60, 220, 48));
});
afterEach(() => jest.restoreAllMocks());

it.each(["model", "relation"])(
  "opens the selected Blog %s using only its Admin V2 binding",
  async (kind) => {
    page();
    fireEvent.click(
      kind === "model"
        ? screen.getByText("Blog article")
        : screen.getByRole("region", { name: "Article placement" }),
    );
    edit();
    const expected =
      kind === "model"
        ? "blog/model/article/" + id
        : "blog/relation/widgets-to-articles/" + link;
    expect(await screen.findByText(expected)).toBeTruthy();
  },
);

it("keeps the cover and its placement in the article branch, separate from scalar fields and the parent grid", async () => {
  page();
  fireEvent.pointerMove(screen.getByAltText("Cover"));
  expect(trigger().textContent).toContain("file-storage / file");
  fireEvent.click(screen.getByText("Subtitle"));
  fireEvent.click(trigger());
  const branch = screen.getByRole("group", { name: "Selected branch" });
  const choices = branch.querySelectorAll('[role="option"]');
  expect(Array.from(choices, (choice) => choice.getAttribute("title"))).toEqual(
    [id, other, link],
  );
  fireEvent.click(choices[1]);
  fireEvent.click(trigger());
  const nested = screen.getByRole("group", { name: "Selected branch" });
  expect(nested.querySelectorAll('[role="option"]')).toHaveLength(2);
  fireEvent.click(
    screen.getByRole("option", { name: /file-storage .*file model/ }),
  );
  edit();
  expect(
    await screen.findByText("file-storage/model/file/" + link),
  ).toBeTruthy();
});

it("uses Startup's own form but excludes read-only, missing and inherited properties", () => {
  const model = { module: "startup", kind: "model" } as const;
  const relation = { ...model, kind: "relation" } as const;
  expect(editorForm({ ...model, name: "custom" })?.kind).toBe("model");
  for (const target of [
    { ...model, name: "history" },
    { ...model, name: "constructor" },
    { ...model, module: "__proto__", name: "custom" },
    { ...relation, name: "reports" },
    { ...relation, name: "locked" },
    { ...relation, name: "custom" },
    { ...model, module: "host", name: "page" },
  ])
    expect(editorForm(target)).toBeUndefined();
});

it("can enter a relation from its own padding and both ways across a child without following a link", async () => {
  const { editor } = page();
  const child = screen.getByText("Buy");
  const placement = screen.getByRole("region", { name: "Placement" });
  fireEvent.pointerMove(placement);
  expect(trigger().getAttribute("aria-label")).toContain(link);
  fireEvent.pointerMove(child);
  expect(trigger().getAttribute("aria-label")).toContain(id);
  fireEvent.pointerMove(placement);
  expect(trigger().getAttribute("aria-label")).toContain(link);
  fireEvent.click(child);
  fireEvent.pointerMove(placement);
  expect(onClick).not.toHaveBeenCalled();
  edit();
  expect(
    await screen.findByText("website-builder/model/button/" + id),
  ).toBeTruthy();
  fireEvent.click(await screen.findByText("Saving"));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(screen.getByText("Saved"));
  expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
  editor.unmount();
  fireEvent.click(child);
  expect(onClick).toHaveBeenCalledTimes(1);
});

it("uses the English picker on a Russian page to select the second placement of the same button", async () => {
  page("ru");
  fireEvent.click(screen.getByText("Again"));
  expect(trigger().textContent).toContain("model");
  fireEvent.click(trigger());
  expect(screen.getByPlaceholderText("Module, record or ID")).toBeTruthy();
  expect(
    screen.getAllByRole("option", { name: /website-builder .*button model/ }),
  ).toHaveLength(2);
  fireEvent.click(
    screen.getByRole("option", { name: /buttons-arrays-to-buttons.*aaaabbbb/ }),
  );
  expect(trigger().textContent).toContain("relation");
  edit();
  expect(
    await screen.findByText(
      "website-builder/relation/buttons-arrays-to-buttons/" + other,
    ),
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Deleted"));
  expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(mockRouter.refresh).toHaveBeenCalledTimes(2), {
    timeout: 2500,
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("rejects incomplete or unsupported targets and clears a replaced node", async () => {
  page();
  fireEvent.click(screen.getByText("Missing"));
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  fireEvent.click(screen.getByText("Unsupported"));
  expect(
    screen.getByRole("button", { name: "Edit" }).hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.click(screen.getByText("Buy"));
  screen.getByText("Buy").setAttribute("data-id", other);
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull(),
  );
});

it("moves focus to the picker for a keyboard selection and unwinds Escape one level at a time", async () => {
  page();
  const input = screen.getByLabelText("Question");
  expect(fireEvent.keyDown(input, { key: "q" })).toBe(false);
  expect(fireEvent.keyDown(screen.getByText("Buy"), { key: "ArrowDown" })).toBe(
    true,
  );
  expect(fireEvent.keyDown(input, { key: "PageDown" })).toBe(true);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(document.activeElement).toBe(trigger());
  expect(trigger().getAttribute("aria-label")).toContain("crm / input");
  fireEvent.keyDown(trigger(), { key: "Escape" });
  expect(exit).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(exit).toHaveBeenCalledTimes(1);
});

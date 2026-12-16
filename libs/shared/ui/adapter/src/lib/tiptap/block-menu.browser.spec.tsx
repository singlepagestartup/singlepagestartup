/** @jest-environment jsdom */
/**
 * BDD Suite: TipTap block menu.
 * Given: an editor configured with optional block actions.
 * When: a writer opens the menu, selects a block or inserts a photo.
 * Then: the editor keeps the intended insertion point and offers only enabled actions.
 */
import "@testing-library/jest-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Editor } from "@tiptap/core";
import { TipTapEditor } from "./editor";
import type { ITipTapEditorProps } from "./view";

const photoId = "72b31919-637c-4a46-824c-c9f0873201d5";
const photoPath = `/public/file-storage/dynamic/publication-images/${photoId}.webp`;
const photoDraft = `draft:${photoId}`;

beforeAll(() => {
  Object.defineProperties(Range.prototype, {
    getClientRects: { value: () => [], configurable: true },
    getBoundingClientRect: { value: () => new DOMRect(), configurable: true },
  });
  HTMLElement.prototype.scrollIntoView = jest.fn();
});

function documentText(value: string) {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: value }],
      },
    ],
  };
}

function getEditor() {
  const box = screen.getByRole("textbox", {
    name: "Article body",
  }) as HTMLElement & { editor: Editor };
  return { box, editor: box.editor };
}

function setup(props: Partial<ITipTapEditorProps> = {}) {
  const defaults: ITipTapEditorProps = {
    value: "",
    label: "Article body",
    appearance: "inline",
    blockMenu: true,
    onValueChange: jest.fn(),
  };
  const rendered = render(<TipTapEditor {...defaults} {...props} />);
  return {
    ...rendered,
    rerenderEditor(next: Partial<ITipTapEditorProps>) {
      rendered.rerender(<TipTapEditor {...defaults} {...props} {...next} />);
    },
  };
}

it("opens from slash, keeps slashes inside URLs and supports Enter and Escape", async () => {
  setup({ value: documentText("https: next ") });
  const { box, editor } = getEditor();
  act(() => editor.commands.setTextSelection(7));
  expect(fireEvent.keyDown(box, { key: "/" })).toBe(true);
  expect(screen.queryByRole("combobox", { name: "Find a block" })).toBeNull();

  act(() => editor.commands.setTextSelection(13));
  expect(fireEvent.keyDown(box, { key: "/" })).toBe(false);
  const search = await screen.findByRole("combobox", { name: "Find a block" });
  expect(search).toHaveFocus();
  fireEvent.keyDown(search, { key: "Escape" });
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(box).toHaveFocus();

  fireEvent.keyDown(box, { key: "/" });
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "quote" },
  });
  fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
  expect(editor.getJSON().content?.[0].type).toBe("blockquote");
  expect(editor.state.doc.textContent).toBe("https: next ");
});

it("opens the block list from the empty editor and offers a private custom action without photo upload", async () => {
  const user = userEvent.setup();
  const onSelect = jest.fn();
  setup({ blockActions: [{ id: "media", label: "Private files", onSelect }] });
  const { box, editor } = getEditor();
  jest.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 1, inside: 0 });
  expect(screen.getByText("Start writing or press /")).toBeVisible();

  fireEvent.contextMenu(box);
  const options = await screen.findAllByRole("option");
  expect(options.slice(0, 2).map((option) => option.textContent)).toEqual([
    "Text",
    "Private files",
  ]);
  expect(screen.queryByRole("option", { name: "Photo" })).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: "Private files" }));
  expect(onSelect).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Insert block" }));
  expect(screen.getByRole("dialog", { name: "Insert block" })).toBeVisible();
  await user.click(document.body);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("inserts a chosen photo between text, edits alt and accepts the saved source without emitting changes", async () => {
  const onInsertPhoto = jest.fn(() => photoDraft);
  const onValueChange = jest.fn();
  const resolvePhotoSrc = jest.fn(
    () => `blob:${window.location.origin}/${photoId}`,
  );
  const { rerenderEditor } = setup({
    value: documentText("Before after"),
    onInsertPhoto,
    onValueChange,
    resolvePhotoSrc,
  });
  const { box, editor } = getEditor();
  act(() => editor.commands.setTextSelection(8));
  fireEvent.click(screen.getByRole("button", { name: "Insert block" }));
  const options = screen.getAllByRole("option");
  expect(options.slice(0, 2).map((option) => option.textContent)).toEqual([
    "Text",
    "Photo",
  ]);
  const search = screen.getByRole("combobox");
  fireEvent.keyDown(search, { key: "ArrowDown" });
  fireEvent.keyDown(search, { key: "Enter" });
  const file = new File(["photo"], "sample.png", { type: "image/png" });
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Choose a photo"), {
      target: { files: [file] },
    });
  });

  expect(onInsertPhoto).toHaveBeenCalledWith(file);
  expect(editor.getJSON().content).toEqual([
    { type: "paragraph", content: [{ type: "text", text: "Before " }] },
    { type: "image", attrs: { src: photoDraft, alt: "" } },
    { type: "paragraph", content: [{ type: "text", text: "after" }] },
  ]);
  expect(box.querySelector("img")).toHaveAttribute(
    "src",
    `blob:${window.location.origin}/${photoId}`,
  );
  act(() => editor.commands.insertContent("continue "));
  expect(editor.getText()).toContain("continue after");

  await act(async () => {
    fireEvent.change(
      screen.getByRole("textbox", { name: "Photo description" }),
      {
        target: { value: "The workspace" },
      },
    );
  });
  expect(box.querySelector("img")).toHaveAttribute("alt", "The workspace");
  const saved = JSON.stringify(editor.getJSON()).replace(photoDraft, photoPath);
  onValueChange.mockClear();
  rerenderEditor({ value: saved });
  await waitFor(() =>
    expect(box.querySelector("img")?.getAttribute("src")).toContain(photoPath),
  );
  expect(onValueChange).not.toHaveBeenCalled();

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  });
  expect(box.querySelector("img")).toBeNull();
});

it.each(["bulletList", "blockquote"])(
  "lifts a photo out of a %s and skips images from pasted HTML",
  async (nodeType) => {
    const onInsertPhoto = jest.fn(() => photoDraft);
    setup({ value: documentText("One two"), onInsertPhoto });
    const { box, editor } = getEditor();
    act(() => {
      if (nodeType === "bulletList") editor.commands.toggleBulletList();
      else editor.commands.toggleBlockquote();
      editor.commands.setTextSelection(editor.state.selection.from + 4);
    });

    fireEvent.click(screen.getByRole("button", { name: "Insert block" }));
    fireEvent.click(screen.getByRole("option", { name: "Photo" }));
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Choose a photo"), {
        target: {
          files: [new File(["photo"], "sample.png", { type: "image/png" })],
        },
      });
    });
    expect(editor.state.doc.child(1).type.name).toBe("image");
    expect(editor.state.doc.firstChild?.textContent).toBe("One ");
    expect(editor.state.doc.child(2).textContent).toBe("two");
    act(() => editor.commands.insertContent("more "));
    expect(editor.state.doc.child(2).textContent).toBe("more two");

    const clipboard = {
      getData: (key: string) =>
        key === "text/html" ? '<img src="https://example.com/remote.png">' : "",
    };
    fireEvent.paste(box, { clipboardData: clipboard });
    expect(
      editor.getJSON().content?.filter(({ type }) => type === "image"),
    ).toHaveLength(1);
  },
);

it("does not open a disabled or non-opt-in block menu", () => {
  const { rerenderEditor } = setup({ disabled: true });
  const { box } = getEditor();
  expect(fireEvent.keyDown(box, { key: "/" })).toBe(true);
  expect(screen.queryByRole("dialog")).toBeNull();
  rerenderEditor({ disabled: false, blockMenu: false });
  expect(fireEvent.keyDown(getEditor().box, { key: "/" })).toBe(true);
  expect(screen.queryByRole("button", { name: "Insert block" })).toBeNull();
});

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

it("offers Video beside Photo and inserts a single playable block with an editable line after it", async () => {
  const blob = `blob:${window.location.origin}/${photoId}`;
  setup({
    onInsertPhoto: () => undefined,
    onInsertVideo: () => photoDraft,
    resolvePhotoSrc: () => blob,
  });
  const { box, editor } = getEditor();
  fireEvent.click(screen.getByRole("button", { name: "Insert block" }));
  expect(
    screen
      .getAllByRole("option")
      .slice(0, 3)
      .map((item) => item.textContent),
  ).toEqual(["Text", "Photo", "Video"]);
  fireEvent.click(screen.getByRole("option", { name: "Video" }));
  const picker = screen.getByLabelText("Choose a video");
  expect(picker).toHaveAttribute("accept", "video/mp4,video/webm");
  await act(async () => {
    fireEvent.change(picker, {
      target: {
        files: [new File(["clip"], "clip.mp4", { type: "video/mp4" })],
      },
    });
  });
  const video = box.querySelector("video");
  expect(video).toHaveAttribute("controls");
  expect(video).toHaveAttribute("src", blob);
  expect(screen.queryByLabelText("Photo description")).toBeNull();
  act(() => editor.commands.insertContent("After the clip"));
  expect(box).toHaveTextContent("After the clip");
  fireEvent.click(screen.getByRole("button", { name: "Remove video" }));
  expect(box.querySelector("video")).toBeNull();
  expect(box).toHaveTextContent("After the clip");
});

it("adds one photo carousel from slash, moves and removes slides independently of the surrounding text", async () => {
  const sources = [photoDraft, "draft:41ddab0f-27dc-4ba3-b42d-f56f1dde9ce9"];
  const resolvePhotoSrc = (src: string) =>
    `blob:${window.location.origin}/${src.slice(6)}`;
  setup({ onInsertSlides: () => sources, resolvePhotoSrc });
  const { box, editor } = getEditor();
  fireEvent.keyDown(box, { key: "/" });
  fireEvent.click(
    await screen.findByRole("option", { name: "Photo carousel" }),
  );
  const picker = screen.getByLabelText("Choose carousel photos");
  expect(picker).toHaveAttribute("multiple");
  expect(picker).toHaveAttribute(
    "accept",
    expect.stringContaining("image/avif"),
  );
  await act(async () => {
    fireEvent.change(picker, {
      target: {
        files: ["first", "second"].map(
          (name) => new File([name], name + ".png", { type: "image/png" }),
        ),
      },
    });
  });
  const click = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
  const current = (index: number) =>
    expect(box.querySelector("img")).toHaveAttribute(
      "src",
      resolvePhotoSrc(sources[index]),
    );
  current(0);
  expect(screen.getByLabelText("Choose more photos")).toHaveAttribute(
    "accept",
    expect.stringContaining("image/avif"),
  );
  expect(JSON.parse(JSON.stringify(editor.getJSON())).content[0].attrs).toEqual(
    { id: null, photos: sources },
  );
  click("Next slide");
  current(1);
  click("Move slide left");
  expect(editor.getJSON().content?.[0]).toMatchObject({
    type: "slider",
    attrs: { photos: sources.toReversed() },
  });
  await waitFor(() => current(1));
  click("Remove slide");
  await waitFor(() => current(0));
  expect(screen.queryByRole("button", { name: "Next slide" })).toBeNull();
  act(() => editor.commands.insertContent("After the carousel"));
  click("Remove carousel");
  await waitFor(() => expect(box.querySelector("img")).toBeNull());
  expect(box).toHaveTextContent("After the carousel");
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
  const picker = screen.getByLabelText("Choose a photo");
  expect(picker).toHaveAttribute(
    "accept",
    expect.stringContaining("image/avif"),
  );
  const file = new File(["photo"], "sample.avif", { type: "image/avif" });
  await act(async () => {
    fireEvent.change(picker, {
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

it("offers the same standalone blocks via slash and plus without changing the existing text", async () => {
  const user = userEvent.setup();
  const onSelect = jest.fn();
  setup({
    value: documentText("Start "),
    blockMenu: "custom",
    blockActions: [
      { id: "photo", label: "Photo", onSelect },
      { id: "divider", label: "Divider", onSelect },
    ],
  });
  const { box, editor } = getEditor();
  act(() => editor.commands.setTextSelection(7));
  fireEvent.keyDown(box, { key: "/" });
  expect(
    (await screen.findAllByRole("option")).map((node) => node.textContent),
  ).toEqual(["Photo", "Divider"]);
  fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
  expect(onSelect).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await user.click(screen.getByRole("button", { name: "Insert block" }));
  await user.click(await screen.findByRole("option", { name: "Divider" }));
  expect(onSelect).toHaveBeenCalledTimes(2);
  expect(editor.state.doc.textContent).toBe("Start ");
  expect(editor.getJSON().content).toHaveLength(1);
});

it("keeps the first photo when the writer continues typing after preview", async () => {
  setup({
    value: {
      type: "doc",
      content: [
        { type: "image", attrs: { src: photoPath, alt: "Notebook" } },
        { type: "paragraph" },
      ],
    },
    onInsertPhoto: jest.fn(),
    placeholder: "Continue writing",
  });
  const { editor } = getEditor();
  await screen.findByText("Continue writing");
  act(() => editor.commands.insertContent("After the photo"));
  expect(screen.getByAltText("Notebook")).toBeVisible();
  expect(editor.getText()).toContain("After the photo");
});

it.each([2, 3, 4, 5])(
  "chooses H%i for a line and keeps a linked heading",
  async (level) => {
    setup({ value: documentText("Chapter") });
    const { editor, box } = getEditor();
    fireEvent.click(screen.getByRole("button", { name: "Insert block" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Heading H" + level }),
    );
    act(() => {
      editor.chain().selectAll().setLink({ href: "/chapter" }).run();
    });
    expect(box.querySelector("h" + level + " a")).toHaveTextContent("Chapter");
  },
);

it.each(["Bullet list", "Numbered list"])(
  "keeps the placeholder off the marker in %s",
  async (name) => {
    setup({ placeholder: "Start a block" });
    expect(screen.getByText("Start a block")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Insert block" }));
    fireEvent.click(await screen.findByRole("option", { name }));
    expect(getEditor().box.querySelector("li")).toBeInTheDocument();
    expect(screen.queryByText("Start a block")).toBeNull();
  },
);

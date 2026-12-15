/** @jest-environment jsdom */
/**
 * BDD Suite: rich text editing after the editor module loads.
 * Given: a mounted rich text field and a saved value.
 * When: the editor initializes and the value changes.
 * Then: the form receives the serialized document and preserves its empty convention.
 */
import type { ReactNode } from "react";
import { render, waitFor } from "@testing-library/react";
import { useEditor } from "@tiptap/react";
import { TipTap, TipTapEditor } from "@sps/ui-adapter/tiptap";

jest.mock("@tiptap/react", () => ({
  useEditor: jest.fn(() => null),
  EditorContent: () => null,
  ReactNodeViewRenderer: jest.fn(),
  NodeViewWrapper: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("sonner", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));

beforeEach(() => jest.clearAllMocks());

describe("rich text editing", () => {
  it.each(["plain text", "serialized TipTap"])(
    "opens a saved %s subtitle in the editor and saves its updates",
    async (format) => {
      const document = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Saved subtitle" }],
          },
        ],
      };
      const form = { setValue: jest.fn() };

      render(
        <TipTap
          {...({
            value:
              format === "plain text"
                ? "Saved subtitle"
                : JSON.stringify(document),
            editable: true,
            emptyValue: "",
            name: "subtitle.ru",
            form,
            field: {},
          } as any)}
        />,
      );
      await waitFor(() => expect(useEditor).toHaveBeenCalled());
      const [options] = jest.mocked(useEditor).mock.calls[0];
      expect(options?.content).toEqual(document);

      const edited = {
        ...document,
        content: [
          {
            ...document.content[0],
            content: [{ type: "text", text: "Дополненный подзаголовок" }],
          },
        ],
      };
      options?.onUpdate?.({
        editor: { getJSON: () => edited, isEmpty: false },
      } as any);
      expect(form.setValue).toHaveBeenLastCalledWith(
        "subtitle.ru",
        JSON.stringify(edited),
      );

      options?.onUpdate?.({
        editor: { getJSON: () => ({ type: "doc" }), isEmpty: true },
      } as any);
      expect(form.setValue).toHaveBeenLastCalledWith("subtitle.ru", "");
    },
  );

  it("keeps the original empty document convention for other rich text fields", async () => {
    const form = { setValue: jest.fn() };
    const blank = { type: "doc", content: [{ type: "paragraph" }] };
    render(
      <TipTap
        {...({
          value: "",
          editable: true,
          name: "description.en",
          form,
          field: {},
        } as any)}
      />,
    );
    await waitFor(() => expect(useEditor).toHaveBeenCalled());
    const [options] = jest.mocked(useEditor).mock.calls[0];
    options?.onUpdate?.({
      editor: { getJSON: () => blank, isEmpty: true },
    } as any);
    expect(form.setValue).toHaveBeenLastCalledWith(
      "description.en",
      JSON.stringify(blank),
    );
  });
  it("loads the editor through its named export", async () => {
    const onValueChange = jest.fn();
    render(
      <TipTapEditor value="Saved description" onValueChange={onValueChange} />,
    );
    await waitFor(() => expect(useEditor).toHaveBeenCalled());

    const [options] = jest.mocked(useEditor).mock.calls[0];
    options?.onUpdate?.({
      editor: { getJSON: () => ({ type: "doc" }), isEmpty: true },
    } as any);
    expect(onValueChange).toHaveBeenCalledWith('{"type":"doc"}', true);
  });

  it("uses the supplied typography for an inline editor", async () => {
    render(
      <TipTapEditor
        value=""
        appearance="inline"
        contentClassName="text-xl"
        label="Introduction"
        onValueChange={jest.fn()}
      />,
    );
    await waitFor(() => expect(useEditor).toHaveBeenCalled());

    const [options] = jest.mocked(useEditor).mock.calls[0];
    expect(options?.editorProps?.attributes).toEqual(
      expect.objectContaining({
        "aria-label": "Introduction",
        class: expect.stringContaining("text-xl"),
      }),
    );
    expect(options?.editorProps?.attributes).not.toEqual(
      expect.objectContaining({
        class: expect.stringContaining("border-input"),
      }),
    );
  });

  it.each([
    { allowCopyButton: undefined, expected: true },
    { allowCopyButton: false, expected: false },
  ])(
    "configures the copy button extension for $allowCopyButton",
    async ({ allowCopyButton, expected }) => {
      render(
        <TipTapEditor
          value=""
          allowCopyButton={allowCopyButton}
          onValueChange={jest.fn()}
        />,
      );
      await waitFor(() => expect(useEditor).toHaveBeenCalled());
      const [options] = jest.mocked(useEditor).mock.calls[0];
      expect(
        options?.extensions?.some(({ name }) => name === "copyButton"),
      ).toBe(expected);
    },
  );

  it("preserves the default CopyButton extension at the legacy editor paths", () => {
    const legacy = jest.requireActual("@sps/shared-ui-shadcn/tiptap");
    const editor = jest.requireActual("@sps/shared-ui-shadcn/tiptap/editor");
    expect(legacy.default.name).toBe("copyButton");
    expect(legacy.default).toBe(editor.default);
    expect(
      jest.requireActual("@sps/shared-ui-shadcn/tiptap/index").default,
    ).toBe(legacy.default);
    expect(legacy.TipTap).toBe(TipTap);
    expect(legacy.TipTapEditor).toBe(TipTapEditor);
  });
});

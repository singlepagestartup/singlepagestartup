"use client";

import { cn } from "@sps/shared-frontend-client-utils";
import { getRichTextEditorValue } from "@sps/shared-frontend-client-utils/rich-text";
import {
  Node,
  mergeAttributes,
  type Editor,
  type JSONContent,
} from "@tiptap/core";
import {
  useEditor,
  useEditorState,
  EditorContent,
  ReactNodeViewRenderer,
  NodeViewWrapper,
} from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Selection } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Toggle } from "@sps/shared-ui-shadcn/toggle";
import Link from "@tiptap/extension-link";
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Italic,
  Link2Icon,
  Link2Off,
  Strikethrough,
  ClipboardCopy,
  Copy,
  Check,
  List,
  Quote,
} from "lucide-react";
import { Button } from "@sps/shared-ui-shadcn/button";
import { toast } from "sonner";
import { headingStyle } from "./content";
import { BlockMenu } from "./block-menu";
import { DocumentWithMedia, Image, PhotoContext, Video, Slider } from "./image";
import type { ITipTapEditorProps, ITipTapEditableProps } from "./view";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    copyButton: {
      insertCopyButton: (text: string) => ReturnType;
    };
  }
}

const CopyButton = Node.create({
  name: "copyButton",

  group: "inline",

  inline: true,

  selectable: false,

  atom: true,

  addAttributes() {
    return {
      text: {
        default: "Copy me!",
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "button",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["button", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CopyButtonView);
  },

  addCommands() {
    return {
      insertCopyButton:
        (text: string) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: { text },
          });
        },
    };
  },
});

function CopyButtonView({ node }) {
  const { text } = node.attrs;
  const [copied, setCopied] = useState(false);

  const copyText = () => {
    setCopied(true);

    navigator.clipboard
      .writeText(text)
      .then(() => {
        toast.info("Text copied to clipboard");
        setTimeout(() => {
          setCopied(false);
        }, 2000);
      })
      .catch((error: any) => {
        toast.error("Failed to copy text to clipboard", error?.message);
      });
  };

  return (
    <NodeViewWrapper as="span" className="inline-flex items-center">
      <Button
        type="button"
        onClick={copyText}
        variant="link"
        className="w-fit p-0"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </Button>
    </NodeViewWrapper>
  );
}

export default CopyButton;

interface IInlineToolbarProps {
  editor: Editor;
  language?: string;
}

function InlineToolbar({ editor, language }: IInlineToolbarProps) {
  const ru = language === "ru";
  const pluginKey = useId();
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [linkInvalid, setLinkInvalid] = useState(false);
  const linkInput = useRef<HTMLInputElement>(null);
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      heading: editor.getAttributes("heading").level,
      blockquote: editor.isActive("blockquote"),
      bulletList: editor.isActive("bulletList"),
      link: editor.isActive("link"),
    }),
  });

  useEffect(() => {
    if (linkOpen) linkInput.current?.focus();
  }, [linkOpen]);

  function applyLink() {
    const href = url.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    const applied = href
      ? chain.setLink({ href }).run()
      : chain.unsetLink().run();
    if (!applied) {
      setLinkInvalid(true);
      return;
    }
    setLinkOpen(false);
  }

  const commands = [
    {
      label: ru ? "Полужирный" : "Bold",
      Icon: Bold,
      active: active.bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: ru ? "Курсив" : "Italic",
      Icon: Italic,
      active: active.italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    ...([2, 3, 4, 5] as const).map((level) => ({
      label: (ru ? "Заголовок H" : "Heading H") + level,
      Icon: [Heading2, Heading3, Heading4, Heading5][level - 2],
      active: active.heading === level,
      run: () => editor.chain().focus().toggleHeading({ level }).run(),
    })),
    {
      label: ru ? "Цитата" : "Quote",
      Icon: Quote,
      active: active.blockquote,
      run: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: ru ? "Список" : "List",
      Icon: List,
      active: active.bulletList,
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: ru ? "Ссылка" : "Link",
      Icon: Link2Icon,
      active: active.link,
      run: () => {
        setUrl(editor.getAttributes("link").href ?? "");
        setLinkInvalid(false);
        setLinkOpen(true);
      },
    },
  ];

  return (
    <BubbleMenu
      editor={editor}
      pluginKey={pluginKey}
      options={{ placement: "top", offset: 10, shift: { padding: 8 } }}
      role="toolbar"
      aria-label={ru ? "Форматирование" : "Formatting"}
      className="z-10 flex max-w-[calc(100vw-1rem)] flex-wrap items-center rounded-xl bg-foreground p-1 text-background shadow-lg"
    >
      {linkOpen ? (
        <div className="flex items-center gap-1">
          <input
            ref={linkInput}
            type="text"
            inputMode="url"
            aria-label={ru ? "Адрес ссылки" : "Link address"}
            aria-invalid={linkInvalid}
            placeholder="https://"
            value={url}
            className="h-9 w-36 rounded-md bg-background/15 px-2 text-sm text-background placeholder:text-background/70 aria-invalid:outline aria-invalid:outline-destructive sm:w-48"
            onChange={(event) => {
              setUrl(event.currentTarget.value);
              setLinkInvalid(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
              if (event.key === "Escape") {
                event.preventDefault();
                setLinkOpen(false);
                editor.commands.focus();
              }
            }}
          />
          <button
            type="button"
            className="grid size-9 place-items-center rounded-lg hover:bg-background/15"
            aria-label={ru ? "Применить ссылку" : "Apply link"}
            onClick={applyLink}
          >
            <Check aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : (
        commands.map(({ label, Icon, active, run }) => (
          <button
            type="button"
            key={label}
            aria-label={label}
            aria-pressed={active}
            title={label}
            className="grid size-9 place-items-center rounded-lg hover:bg-background/15 aria-pressed:bg-background/25"
            onMouseDown={(event) => event.preventDefault()}
            onClick={run}
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        ))
      )}
    </BubbleMenu>
  );
}

export function TipTapEditor(props: ITipTapEditorProps) {
  const ru = props.language === "ru";
  const inline = props.appearance === "inline";
  const blockMenu = inline && props.blockMenu;
  const allowCopyButton = props.allowCopyButton !== false;
  const content = useMemo(() => {
    if (typeof props.value !== "string") return props.value;
    const serialized = getRichTextEditorValue(props.value);
    return serialized ? (JSON.parse(serialized) as JSONContent) : "";
  }, [props.value]);
  const editor = useEditor({
    immediatelyRender: false,
    autofocus: props.autoFocus,
    onCreate: ({ editor }) => {
      // A leading media block is selectable. Start typing on the line after it
      // when the author reopens the document or returns from preview.
      const { doc, selection } = editor.state;
      if (
        (!props.onInsertPhoto &&
          !props.onInsertVideo &&
          !props.onInsertSlides) ||
        selection.from !== 0 ||
        doc.firstChild?.type.spec.group !== "publicationMedia"
      )
        return;
      const cursor = Selection.findFrom(doc.resolve(0), 1, true);
      if (cursor) editor.commands.setTextSelection(cursor.from);
    },
    extensions: [
      StarterKit.configure({ document: false, link: false }),
      Link.configure({ openOnClick: false, autolink: true }),
      DocumentWithMedia,
      Image,
      Video,
      Slider,
      ...(allowCopyButton ? [CopyButton] : []),
    ],
    content,
    editable: !props.disabled,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        ...(props.label && { "aria-label": props.label }),
        ...(props.disabled && { "aria-disabled": "true" }),
        class: cn(
          inline
            ? "prose dark:prose-invert min-h-16 w-full max-w-none text-lg leading-8 text-foreground outline-none [&_p]:my-4 [&>p:first-child]:mt-0 [&_blockquote]:border-primary/40 [&_blockquote]:text-muted-foreground"
            : "prose dark:prose-invert w-full max-w-none min-h-32 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring",
          inline && headingStyle,
          inline ? props.contentClassName : props.className,
        ),
      },
    },
    onUpdate: ({ editor }) =>
      props.onValueChange(JSON.stringify(editor.getJSON()), editor.isEmpty),
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const matches = content
      ? JSON.stringify(content) === JSON.stringify(editor.getJSON())
      : editor.isEmpty;
    if (!matches) editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, content]);

  useEffect(() => {
    if (editor && editor.isEditable === Boolean(props.disabled))
      editor.setEditable(!props.disabled, false);
  }, [editor, props.disabled]);

  const setLink = useCallback(() => {
    if (!editor) {
      return;
    }

    const previousUrl = editor.getAttributes("link").href;
    const url = window.prompt("URL", previousUrl);

    // cancelled
    if (url === null) {
      return;
    }

    // empty
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();

      return;
    }

    // update link
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }, [editor]);

  if (!editor) {
    return null;
  }

  return (
    <div
      className={cn("relative flex min-w-0 flex-col gap-1", props.className)}
    >
      {inline ? (
        <>
          {!props.disabled && (
            <InlineToolbar editor={editor} language={props.language} />
          )}
          {!blockMenu && !content && props.placeholder && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-0 top-0 text-muted-foreground/75"
            >
              {props.placeholder}
            </span>
          )}
        </>
      ) : (
        <div className="flex max-w-full flex-wrap gap-1 rounded-lg bg-muted/40">
          <Toggle
            aria-label={ru ? "Заголовок 1" : "Heading 1"}
            data-state={editor.isActive("heading", { level: 1 }) ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleHeading({ level: 1 }).run();
              }}
            >
              <Heading1 className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Заголовок 2" : "Heading 2"}
            data-state={editor.isActive("heading", { level: 2 }) ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleHeading({ level: 2 }).run();
              }}
            >
              <Heading2 className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Заголовок 3" : "Heading 3"}
            data-state={editor.isActive("heading", { level: 3 }) ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleHeading({ level: 3 }).run();
              }}
            >
              <Heading3 className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Заголовок 4" : "Heading 4"}
            data-state={editor.isActive("heading", { level: 4 }) ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleHeading({ level: 4 }).run();
              }}
            >
              <Heading4 className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Заголовок 5" : "Heading 5"}
            data-state={editor.isActive("heading", { level: 5 }) ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleHeading({ level: 5 }).run();
              }}
            >
              <Heading5 className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Заголовок 6" : "Heading 6"}
            data-state={editor.isActive("heading", { level: 6 }) ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleHeading({ level: 6 }).run();
              }}
            >
              <Heading6 className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Полужирный" : "Bold"}
            data-state={editor.isActive("bold") ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleBold().run();
              }}
            >
              <Bold className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Курсив" : "Italic"}
            data-state={editor.isActive("italic") ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleItalic().run();
              }}
            >
              <Italic className="h-4 w-4" />
            </button>
          </Toggle>
          <Toggle
            aria-label={ru ? "Зачёркнутый" : "Strikethrough"}
            data-state={editor.isActive("strike") ? "on" : "off"}
            asChild={true}
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();

                editor.chain().focus().toggleStrike().run();
              }}
            >
              <Strikethrough className="h-4 w-4" />
            </button>
          </Toggle>

          {editor.isActive("link") ? (
            <Toggle
              aria-label={ru ? "Удалить ссылку" : "Remove link"}
              data-state="on"
              asChild={true}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();

                  editor.chain().focus().unsetLink().run();
                }}
              >
                <Link2Off className="h-4 w-4" />
              </button>
            </Toggle>
          ) : (
            <Toggle
              aria-label={ru ? "Добавить ссылку" : "Add link"}
              data-state="off"
              asChild={true}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();

                  setLink();
                }}
              >
                <Link2Icon className="h-4 w-4" />
              </button>
            </Toggle>
          )}
          {allowCopyButton && (
            <Button
              type="button"
              aria-label={ru ? "Кнопка копирования" : "Insert copy button"}
              onClick={() => {
                const text = window.prompt(
                  ru ? "Текст для копирования" : "Text to copy",
                );
                if (text) {
                  editor.chain().focus().insertCopyButton(text).run();
                }
              }}
              variant="outline"
              className="w-fit"
            >
              <ClipboardCopy className="h-4 w-4" />
            </Button>
          )}
        </div>
      )}
      <PhotoContext.Provider
        value={{
          language: props.language,
          disabled: props.disabled,
          resolvePhotoSrc: props.resolvePhotoSrc,
          onInsertSlides: props.onInsertSlides,
        }}
      >
        {blockMenu ? (
          <BlockMenu
            editor={editor}
            language={props.language}
            disabled={props.disabled}
            placeholder={props.placeholder}
            onInsertPhoto={props.onInsertPhoto}
            onInsertVideo={props.onInsertVideo}
            onInsertSlides={props.onInsertSlides}
            onPhotoError={props.onPhotoError}
            blockActions={props.blockActions}
            customOnly={blockMenu === "custom"}
          >
            <EditorContent editor={editor} />
          </BlockMenu>
        ) : (
          <EditorContent editor={editor} />
        )}
      </PhotoContext.Provider>
    </div>
  );
}

export const TipTapEditable = forwardRef<
  HTMLInputElement,
  ITipTapEditableProps
>(function TipTapEditable(props, ref) {
  return (
    <TipTapEditor
      value={props.value}
      className={props.className}
      label={props.label}
      disabled={props.disabled}
      onValueChange={(value, empty) =>
        props.form.setValue(
          props.name,
          empty ? (props.emptyValue ?? value) : value,
        )
      }
    />
  );
});

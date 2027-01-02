"use client";

import { Button } from "@sps/shared-ui-shadcn/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@sps/shared-ui-shadcn/popover";
import { Node, type Editor, type JSONContent } from "@tiptap/core";
import {
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
  useEditorState,
  type NodeViewProps,
} from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Braces,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Trash2,
  Type,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

interface IRichField {
  language?: "en" | "ru";
  label: string;
  value: string | JSONContent;
  onChange?: (value: string | JSONContent) => void;
  onInsertPhoto?: (file: File) => string;
  resolvePhotoSrc?: (id: string) => string | undefined;
  blockActions?: IBlockAction[];
}

interface IBlockAction {
  label: string;
  Icon: LucideIcon;
  run: () => void;
  opensFileDialog?: true;
}

const PhotoContext = createContext<{
  en?: boolean;
  editable: boolean;
  resolvePhotoSrc?: IRichField["resolvePhotoSrc"];
}>({ editable: false });

function Photo({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const { en, editable, resolvePhotoSrc } = useContext(PhotoContext);
  const { src, alt } = node.attrs;
  const url = typeof src === "string" ? resolvePhotoSrc?.(src) : undefined;

  return (
    <NodeViewWrapper
      as="figure"
      contentEditable={false}
      className="not-prose my-5 overflow-hidden rounded-xl border border-border"
    >
      {url && (
        <img
          src={url}
          alt={alt}
          draggable={false}
          className="mx-auto max-h-[60vh] w-full object-contain"
        />
      )}
      {editable && (
        <figcaption className="flex items-center gap-2 border-t border-border px-3 py-1.5">
          <input
            type="text"
            aria-label={en ? "Image description" : "Описание фото"}
            placeholder={en ? "Image description" : "Описание фото"}
            value={alt}
            maxLength={500}
            className="h-10 min-w-0 flex-1 rounded-md bg-transparent px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
            onChange={(event) =>
              updateAttributes({ alt: event.currentTarget.value })
            }
          />
          <Button
            type="button"
            variant="destructive-ghost"
            size="icon"
            aria-label={en ? "Remove image" : "Удалить фото"}
            className="size-11 shrink-0 rounded-xl"
            onClick={deleteNode}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </figcaption>
      )}
    </NodeViewWrapper>
  );
}

const PhotoNode = Node.create({
  name: "image",
  group: "block",
  atom: true,

  addAttributes() {
    return { src: { default: null }, alt: { default: "" } };
  },

  renderHTML() {
    return ["span", { "data-photo-placeholder": "" }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(Photo);
  },
});

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const photoLimit = 8 * 1024 * 1024;

export function RichField({
  language,
  label,
  value,
  onChange,
  onInsertPhoto,
  resolvePhotoSrc,
  blockActions = [],
}: IRichField) {
  const en = language === "en";
  const insertBlock = en ? "Insert block" : "Вставить блок";
  const toolbarId = useId();
  const listId = useId();
  const surface = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const filePosition = useRef<number | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [top, setTop] = useState(0);
  const [query, setQuery] = useState("");
  const [activeOption, setActiveOption] = useState(0);
  const [photoError, setPhotoError] = useState("");

  function openAt(at: number) {
    setPosition(at);
    setQuery("");
    setActiveOption(0);
  }

  const editor = useEditor({
    immediatelyRender: false,
    editable: Boolean(onChange),
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      ...(resolvePhotoSrc ? [PhotoNode] : []),
    ],
    content: value,
    onUpdate: ({ editor }) => {
      onChange?.(editor.isEmpty ? "" : editor.getJSON());
    },
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": label,
        "aria-multiline": "true",
        class:
          "prose dark:prose-invert scroll-mt-24 min-h-8 max-w-none text-lg leading-8 text-foreground outline-none [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:leading-tight [&_p]:my-4 [&_p:first-child]:mt-0 [&_blockquote]:border-primary/40 [&_blockquote]:text-muted-foreground",
      },
      handleKeyDown(view, event) {
        const { empty, $from } = view.state.selection;
        if (
          !onChange ||
          event.target !== view.dom ||
          !$from.parent.isTextblock ||
          $from.parent.type.name === "codeBlock"
        ) {
          return false;
        }
        const shortcut =
          event.key === "/" &&
          empty &&
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.isComposing &&
          ($from.parentOffset === 0 ||
            /\s$/u.test(
              $from.parent.textBetween(0, $from.parentOffset, "\ufffc"),
            ));
        if (
          !shortcut &&
          event.key !== "ContextMenu" &&
          !(event.shiftKey && event.key === "F10")
        ) {
          return false;
        }
        openAt($from.pos);
        return true;
      },
      handleDOMEvents: {
        contextmenu(view, event) {
          if (
            !onChange ||
            !(event.target instanceof Element) ||
            !event.target.closest("p, h1, h2, h3, h4, h5, h6")
          ) {
            return false;
          }
          const at =
            view.posAtCoords({ left: event.clientX, top: event.clientY })
              ?.pos ?? view.state.selection.from;
          if (!view.state.doc.resolve(at).parent.isTextblock) return false;
          event.preventDefault();
          openAt(at);
          return true;
        },
      },
    },
  });
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold"),
      italic: editor?.isActive("italic"),
      heading: editor?.isActive("heading", { level: 2 }),
      blockquote: editor?.isActive("blockquote"),
      bulletList: editor?.isActive("bulletList"),
      link: editor?.isActive("link"),
      caret: editor?.state.selection.from,
      emptyLine:
        editor?.state.selection.empty &&
        editor.state.selection.$from.parent.isTextblock &&
        editor.state.selection.$from.parent.type.name !== "codeBlock" &&
        editor.state.selection.$from.parent.content.size === 0,
    }),
  });

  const anchor = position ?? active?.caret;
  useLayoutEffect(() => {
    if (!editor || anchor === undefined || !surface.current) return;
    const update = () => {
      const bounds = surface.current?.getBoundingClientRect();
      if (!bounds) return;
      const safePosition = Math.min(anchor, editor.state.doc.content.size);
      setTop(
        Math.max(0, editor.view.coordsAtPos(safePosition).top - bounds.top),
      );
    };
    update();
    // Loading an image above the caret changes the line position without moving the selection.
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(update);
    if (surface.current) observer?.observe(surface.current);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [editor, anchor]);

  function focusAt(editor: Editor, at: number) {
    editor.commands.setTextSelection(at);
    editor.view.focus();
  }

  function insertPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    const at = filePosition.current;
    filePosition.current = null;
    if (!editor || !onInsertPhoto || !file || at === null) return;

    if (!photoTypes.includes(file.type)) {
      setPhotoError(
        en
          ? "Choose a JPG, PNG or WebP image."
          : "Выберите фото в формате JPG, PNG или WebP.",
      );
    } else if (file.size > photoLimit) {
      setPhotoError(
        en
          ? "Choose an image up to 8 MB."
          : "Фото должно весить не больше 8 МБ.",
      );
    } else {
      const inserted = editor.commands.insertContentAt(at, [
        { type: "image", attrs: { src: onInsertPhoto(file), alt: "" } },
        { type: "paragraph" },
      ]);
      if (inserted) {
        setPhotoError("");
        editor.view.focus();
        return;
      }
      setPhotoError(
        en ? "Could not insert photo." : "Не удалось добавить фото.",
      );
    }

    focusAt(editor, at);
  }

  const choices: IBlockAction[] = editor
    ? [
        {
          label: en ? "Text" : "Текст",
          Icon: Type,
          run: () => editor.commands.setParagraph(),
        },
        {
          label: en ? "Heading" : "Заголовок",
          Icon: Heading2,
          run: () => editor.commands.setHeading({ level: 2 }),
        },
        {
          label: en ? "Bulleted list" : "Маркированный список",
          Icon: List,
          run: () => editor.commands.toggleBulletList(),
        },
        {
          label: en ? "Numbered list" : "Нумерованный список",
          Icon: ListOrdered,
          run: () => editor.commands.toggleOrderedList(),
        },
        {
          label: en ? "Quote" : "Цитата",
          Icon: Quote,
          run: () => editor.commands.toggleBlockquote(),
        },
        {
          label: en ? "Code" : "Код",
          Icon: Braces,
          run: () => editor.commands.setCodeBlock(),
        },
        {
          label: en ? "Divider" : "Разделитель",
          Icon: Minus,
          run: () => editor.commands.setHorizontalRule(),
        },
        ...(onInsertPhoto
          ? [
              {
                label: en ? "Photo" : "Фото",
                Icon: ImagePlus,
                run: () => fileInput.current?.click(),
                opensFileDialog: true as const,
              },
            ]
          : []),
        ...blockActions,
      ]
    : [];
  const matches = choices.filter(({ label }) =>
    label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function select(choice: IBlockAction) {
    if (!editor || position === null) return;
    setPosition(null);
    filePosition.current = choice.opensFileDialog ? position : null;
    if (!choice.opensFileDialog) focusAt(editor, position);
    choice.run();
  }

  function navigate(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && matches[activeOption]) {
      event.preventDefault();
      select(matches[activeOption]);
    }
    if (
      matches.length &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      event.preventDefault();
      const step = event.key === "ArrowUp" ? -1 : 1;
      const next = (activeOption + step + matches.length) % matches.length;
      setActiveOption(next);
      document
        .getElementById(`${listId}-${next}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }
  const commands = editor
    ? [
        {
          label: en ? "Bold" : "Полужирный",
          Icon: Bold,
          active: active?.bold,
          run: () => editor.chain().focus().toggleBold().run(),
        },
        {
          label: en ? "Italic" : "Курсив",
          Icon: Italic,
          active: active?.italic,
          run: () => editor.chain().focus().toggleItalic().run(),
        },
        {
          label: en ? "Subheading" : "Подзаголовок",
          Icon: Heading2,
          active: active?.heading,
          run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        },
        {
          label: en ? "Quote" : "Цитата",
          Icon: Quote,
          active: active?.blockquote,
          run: () => editor.chain().focus().toggleBlockquote().run(),
        },
        {
          label: en ? "List" : "Список",
          Icon: List,
          active: active?.bulletList,
          run: () => editor.chain().focus().toggleBulletList().run(),
        },
        {
          label: en ? "Link" : "Ссылка",
          Icon: Link2,
          active: active?.link,
          run: () => {
            const url = window.prompt(
              en ? "Link address" : "Адрес ссылки",
              editor.getAttributes("link").href ?? "",
            );
            if (url === null) return;
            const chain = editor.chain().focus().extendMarkRange("link");
            if (url.trim()) chain.setLink({ href: url.trim() }).run();
            else chain.unsetLink().run();
          },
        },
      ]
    : [];

  return (
    <div
      ref={surface}
      className={onChange ? "relative min-w-0 ps-10 sm:ps-0" : "min-w-0"}
    >
      {editor && onChange && (
        <BubbleMenu
          editor={editor}
          pluginKey={toolbarId}
          options={{ placement: "top", offset: 10 }}
          role="toolbar"
          aria-label={en ? "Formatting" : "Форматирование"}
          className="flex items-center rounded-xl bg-foreground p-1 text-background shadow-lg"
        >
          {commands.map(({ label, Icon, active, run }) => (
            <button
              type="button"
              key={label}
              aria-label={label}
              aria-pressed={active}
              title={label}
              className="grid size-9 place-items-center rounded-lg hover:bg-background/15 active:bg-background/30 focus-visible:bg-background/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-background aria-pressed:bg-background/25"
              onMouseDown={(event) => event.preventDefault()}
              onClick={run}
            >
              <Icon className="size-4" aria-hidden="true" />
            </button>
          ))}
        </BubbleMenu>
      )}
      {editor && onChange && (
        <Popover
          open={position !== null}
          onOpenChange={(open) => {
            if (open) openAt(editor.state.selection.from);
            else setPosition(null);
          }}
        >
          <div className="absolute start-0 z-10 sm:-start-12" style={{ top }}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={insertBlock}
                title={insertBlock}
                className="grid size-9 place-items-center rounded-full border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground active:bg-border focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            </PopoverTrigger>
          </div>
          <PopoverContent
            aria-label={insertBlock}
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="w-72 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border-border p-1.5"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              search.current?.focus();
            }}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onEscapeKeyDown={(event) => {
              event.preventDefault();
              if (position === null) return;
              setPosition(null);
              focusAt(editor, position);
            }}
          >
            <input
              ref={search}
              role="combobox"
              aria-label={en ? "Search blocks" : "Найти блок"}
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls={listId}
              aria-activedescendant={
                matches[activeOption] ? `${listId}-${activeOption}` : undefined
              }
              placeholder={en ? "Search blocks…" : "Найти блок…"}
              value={query}
              className="h-10 w-full rounded-md bg-background px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
              onChange={(event) => {
                setQuery(event.currentTarget.value);
                setActiveOption(0);
              }}
              onKeyDown={navigate}
            />
            <div
              id={listId}
              role="listbox"
              aria-label={insertBlock}
              className="max-h-64 overflow-y-auto p-0.5"
            >
              {matches.map((choice, index) => (
                <button
                  type="button"
                  role="option"
                  tabIndex={-1}
                  key={choice.label}
                  id={`${listId}-${index}`}
                  aria-selected={activeOption === index}
                  className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm aria-selected:bg-muted aria-selected:text-foreground"
                  onPointerMove={() => setActiveOption(index)}
                  onClick={() => select(choice)}
                >
                  <choice.Icon
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {choice.label}
                </button>
              ))}
            </div>
            {matches.length === 0 && (
              <p
                role="status"
                className="px-2.5 py-2 text-sm text-muted-foreground"
              >
                {en ? "No blocks found." : "Блоки не найдены."}
              </p>
            )}
          </PopoverContent>
        </Popover>
      )}
      {onChange &&
        position === null &&
        (active?.emptyLine || editor?.isEmpty) && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-e-0 start-10 truncate text-lg leading-8 text-muted-foreground/75 sm:start-0"
            style={{ top }}
          >
            {en
              ? "Press / for photos, videos and other blocks"
              : "Фото, видео и другие блоки по /"}
          </span>
        )}
      <PhotoContext.Provider
        value={{ en, editable: Boolean(onChange), resolvePhotoSrc }}
      >
        <EditorContent editor={editor} />
      </PhotoContext.Provider>
      {photoError && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {photoError}
        </p>
      )}
      {onInsertPhoto && (
        <input
          ref={fileInput}
          type="file"
          hidden
          accept={photoTypes.join(",")}
          aria-label={en ? "Choose a photo" : "Выбрать фото"}
          onChange={insertPhoto}
        />
      )}
    </div>
  );
}

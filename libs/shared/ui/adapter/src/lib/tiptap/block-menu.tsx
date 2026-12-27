"use client";

import {
  isPublicationPhotoFile,
  publicationPhotoAccept,
} from "@sps/shared-utils";
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { useEditorState } from "@tiptap/react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@sps/shared-ui-shadcn/popover";
import {
  Braces,
  Film,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  ImagePlus,
  List,
  ListOrdered,
  Minus,
  PanelsTopLeft,
  Plus,
  Quote,
  Type,
  type LucideIcon,
} from "lucide-react";
import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { insertMediaAt } from "./image";
import { acceptsMediaSource } from "./photo-source";
import type { ITipTapBlockAction, ITipTapEditorProps } from "./view";

interface IBlockMenuProps extends Pick<
  ITipTapEditorProps,
  | "disabled"
  | "language"
  | "placeholder"
  | "onInsertPhoto"
  | "onInsertVideo"
  | "onInsertSlides"
  | "onPhotoError"
  | "blockActions"
> {
  customOnly?: boolean;
  editor: Editor;
  children: ReactNode;
}

interface IBlockChoice {
  id: string;
  label: string;
  Icon: LucideIcon;
  run: (position: number) => void;
}

const videoTypes = ["video/mp4", "video/webm"];

function isTextPosition(editor: Editor, position: number) {
  const parent = editor.state.doc.resolve(position).parent;
  return parent.isTextblock && parent.type.name !== "codeBlock";
}

function usesSlashShortcut(editor: Editor, event: KeyboardEvent) {
  if (
    event.key !== "/" ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.isComposing
  ) {
    return false;
  }
  const { empty, $from } = editor.state.selection;
  return (
    empty &&
    isTextPosition(editor, $from.pos) &&
    ($from.parentOffset === 0 ||
      /\s$/u.test(
        $from.parent.textBetween(0, $from.parentOffset, "\ufffc", "\ufffc"),
      ))
  );
}

function extraChoices(actions: ITipTapBlockAction[]): IBlockChoice[] {
  return actions.map(({ id, label, Icon, onSelect }) => ({
    id: `custom-${id}`,
    label,
    Icon: Icon ?? Plus,
    run: onSelect,
  }));
}

export function BlockMenu({
  editor,
  language,
  disabled,
  placeholder,
  onInsertPhoto,
  onInsertVideo,
  onInsertSlides,
  onPhotoError,
  blockActions = [],
  customOnly,
  children,
}: IBlockMenuProps) {
  const ru = language === "ru";
  const listId = useId();
  const surface = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const canInsertPhoto = Boolean(onInsertPhoto);
  const canInsertVideo = Boolean(onInsertVideo);
  const slidesInput = useRef<HTMLInputElement>(null);
  const canInsertSlides = Boolean(onInsertSlides);
  const insertionPoint = useRef<number | null>(null);
  const mediaPosition = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const [top, setTop] = useState(0);
  const [mediaError, setMediaError] = useState<string>();
  const selection = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { selection } = editor.state;
      return {
        position: selection.from,
        emptyLine:
          selection.empty &&
          selection.$from.depth === 1 &&
          selection.$from.parent.type.name === "paragraph" &&
          selection.$from.parent.content.size === 0,
      };
    },
  });

  const setPosition = useCallback(
    (position: number) => {
      try {
        const rect = surface.current?.getBoundingClientRect();
        if (rect)
          setTop(Math.max(0, editor.view.coordsAtPos(position).top - rect.top));
      } catch {
        setTop(0);
      }
    },
    [editor],
  );

  useLayoutEffect(() => {
    const update = () =>
      setPosition(insertionPoint.current ?? selection.position);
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
  }, [selection.position, setPosition]);

  useLayoutEffect(() => {
    // A media block can finish loading and move the insertion point below the viewport.
    if (!open || !trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      trigger.current.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [open, top]);

  const openAt = useCallback(
    (position: number) => {
      insertionPoint.current = position;
      setPosition(position);
      setQuery("");
      setHighlighted(0);
      setOpen(true);
    },
    [setPosition],
  );

  const focusAt = useCallback(
    (position: number) => {
      editor.commands.command(({ tr }) => {
        const cursor = tr.doc.resolve(Math.min(position, tr.doc.content.size));
        tr.setSelection(TextSelection.between(cursor, cursor));
        return true;
      });
      editor.view.focus();
    },
    [editor],
  );

  useEffect(() => {
    const inputs = [fileInput.current, videoInput.current, slidesInput.current];
    const cancel = () => {
      if (mediaPosition.current !== null && editor.isEditable) {
        focusAt(mediaPosition.current);
      }
      mediaPosition.current = null;
    };
    for (const input of inputs) input?.addEventListener("cancel", cancel);
    return () => {
      for (const input of inputs) input?.removeEventListener("cancel", cancel);
    };
  }, [canInsertPhoto, canInsertVideo, canInsertSlides, editor, focusAt]);

  useEffect(() => {
    if (disabled) return;

    const dom = editor.view.dom;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.target !== dom ||
        !editor.isEditable ||
        !(
          usesSlashShortcut(editor, event) ||
          ((event.key === "ContextMenu" ||
            (event.shiftKey && event.key === "F10")) &&
            isTextPosition(editor, editor.state.selection.from))
        )
      ) {
        return;
      }
      event.preventDefault();
      openAt(editor.state.selection.from);
    };
    const onContext = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        !editor.isEditable ||
        !(event.target instanceof Element) ||
        (event.target !== dom &&
          !event.target.closest("p, h1, h2, h3, h4, h5, h6"))
      ) {
        return;
      }
      const position =
        editor.view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        })?.pos ?? editor.state.selection.from;
      const insertAt = isTextPosition(editor, position)
        ? position
        : editor.state.selection.from;
      if (!isTextPosition(editor, insertAt)) return;
      event.preventDefault();
      openAt(insertAt);
    };
    dom.addEventListener("keydown", onKey, true);
    dom.addEventListener("contextmenu", onContext);
    return () => {
      dom.removeEventListener("keydown", onKey, true);
      dom.removeEventListener("contextmenu", onContext);
    };
  }, [disabled, editor, openAt]);

  function close() {
    insertionPoint.current = null;
    setPosition(editor.state.selection.from);
    setOpen(false);
  }

  function chooseMedia(position: number, input: HTMLInputElement | null) {
    mediaPosition.current = position;
    setMediaError(undefined);
    input?.click();
  }

  function insertMedia(
    event: ChangeEvent<HTMLInputElement>,
    kind: "image" | "video" | "slider",
  ) {
    const files = Array.from(event.currentTarget.files ?? []);
    const [file] = files;
    event.currentTarget.value = "";
    const position = Math.min(
      mediaPosition.current ?? editor.state.selection.from,
      editor.state.doc.content.size,
    );
    mediaPosition.current = null;
    if (kind === "slider") {
      if (!file || disabled || !editor.isEditable || !onInsertSlides) return;
      const photos = onInsertSlides(files);
      if (!photos || !insertMediaAt(editor, position, photos, "slider"))
        focusAt(position);
      return;
    }
    const insert = kind === "video" ? onInsertVideo : onInsertPhoto;
    if (disabled || !editor.isEditable || !insert) return;
    if (!file) return;

    let error: string | undefined;
    if (kind === "video" && !videoTypes.includes(file.type)) {
      error = ru
        ? "Выберите видео в формате MP4 или WebM."
        : "Choose an MP4 or WebM video.";
    } else if (kind === "image" && !isPublicationPhotoFile(file)) {
      error = ru
        ? "Выберите фото в формате JPG, PNG, WebP или AVIF."
        : "Choose a JPG, PNG, WebP or AVIF photo.";
    } else {
      const src = insert(file);
      if (src === undefined) {
        focusAt(position);
        return;
      }
      if (
        acceptsMediaSource(src, kind) &&
        insertMediaAt(editor, position, src, kind)
      )
        return;
      error =
        kind === "video"
          ? ru
            ? "Не удалось добавить видео."
            : "Could not insert the video."
          : ru
            ? "Не удалось добавить фото."
            : "Could not insert the photo.";
    }

    focusAt(position);
    if (onPhotoError) onPhotoError(error);
    else setMediaError(error);
  }

  const choices: IBlockChoice[] = customOnly
    ? extraChoices(blockActions)
    : [
        ...(blockActions.some((entry) => entry.id === "text")
          ? []
          : [
              {
                id: "paragraph",
                label: ru ? "Текст" : "Text",
                Icon: Type,
                run: () => editor.commands.setParagraph(),
              },
            ]),
        ...(onInsertPhoto
          ? [
              {
                id: "photo",
                label: ru ? "Фото" : "Photo",
                Icon: ImagePlus,
                run: (position: number) =>
                  chooseMedia(position, fileInput.current),
              },
            ]
          : []),
        ...(onInsertVideo
          ? [
              {
                id: "video",
                label: ru ? "Видео" : "Video",
                Icon: Film,
                run: (position: number) =>
                  chooseMedia(position, videoInput.current),
              },
            ]
          : []),
        ...(onInsertSlides
          ? [
              {
                id: "slider",
                label: ru ? "Карусель фото" : "Photo carousel",
                Icon: PanelsTopLeft,
                run: (position: number) =>
                  chooseMedia(position, slidesInput.current),
              },
            ]
          : []),
        ...extraChoices(blockActions),
        ...([2, 3, 4, 5] as const).map((level) => ({
          id: "heading-" + level,
          label: (ru ? "Заголовок H" : "Heading H") + level,
          Icon: [Heading2, Heading3, Heading4, Heading5][level - 2],
          run: () => editor.commands.setHeading({ level }),
        })),
        {
          id: "bullets",
          label: ru ? "Маркированный список" : "Bullet list",
          Icon: List,
          run: () => editor.commands.toggleBulletList(),
        },
        {
          id: "numbers",
          label: ru ? "Нумерованный список" : "Numbered list",
          Icon: ListOrdered,
          run: () => editor.commands.toggleOrderedList(),
        },
        {
          id: "quote",
          label: ru ? "Цитата" : "Quote",
          Icon: Quote,
          run: () => editor.commands.toggleBlockquote(),
        },
        {
          id: "code",
          label: ru ? "Код" : "Code block",
          Icon: Braces,
          run: () => editor.commands.setCodeBlock(),
        },
        ...(blockActions.some((entry) => entry.id === "divider")
          ? []
          : [
              {
                id: "divider",
                label: ru ? "Разделитель" : "Divider",
                Icon: Minus,
                run: () => editor.commands.setHorizontalRule(),
              },
            ]),
      ];
  const filtered = choices.filter(({ label }) =>
    label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function choose(choice: IBlockChoice) {
    const position = insertionPoint.current ?? editor.state.selection.from;
    close();
    if (!["photo", "video", "slider"].includes(choice.id)) focusAt(position);
    choice.run(position);
  }

  function onSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (filtered[highlighted]) choose(filtered[highlighted]);
    }
    if (!filtered.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next =
        (highlighted + direction + filtered.length) % filtered.length;
      setHighlighted(next);
      document
        .getElementById(`${listId}-${filtered[next].id}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }

  const menuLabel = ru ? "Вставить блок" : "Insert block";
  return (
    <div
      ref={surface}
      className="relative min-w-0 ps-10 sm:ps-0 max-sm:[&_figure]:-ms-10"
    >
      <Popover
        open={!disabled && open}
        onOpenChange={(next) => {
          if (next) openAt(editor.state.selection.from);
          else close();
        }}
      >
        <div className="absolute start-0 z-10 sm:-start-12" style={{ top }}>
          <PopoverTrigger asChild>
            <button
              ref={trigger}
              type="button"
              aria-label={menuLabel}
              title={menuLabel}
              disabled={disabled}
              className="grid size-9 place-items-center rounded-full border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:invisible"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </PopoverTrigger>
        </div>
        <PopoverContent
          aria-label={menuLabel}
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="w-72 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border-border p-1.5"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            search.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            const position =
              insertionPoint.current ?? editor.state.selection.from;
            close();
            focusAt(position);
          }}
        >
          <input
            ref={search}
            role="combobox"
            aria-label={ru ? "Найти блок" : "Find a block"}
            placeholder={ru ? "Найти блок…" : "Find a block…"}
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={
              filtered[highlighted]
                ? `${listId}-${filtered[highlighted].id}`
                : undefined
            }
            className="h-10 w-full rounded-md border border-transparent bg-background px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setHighlighted(0);
            }}
            onKeyDown={onSearchKeyDown}
          />
          <div
            id={listId}
            role="listbox"
            aria-label={menuLabel}
            className="max-h-64 overflow-y-auto p-0.5"
          >
            {filtered.map((choice, index) => (
              <button
                key={choice.id}
                type="button"
                role="option"
                id={`${listId}-${choice.id}`}
                tabIndex={-1}
                aria-selected={highlighted === index}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm aria-selected:bg-muted aria-selected:text-foreground"
                onPointerMove={() => setHighlighted(index)}
                onClick={() => choose(choice)}
              >
                <choice.Icon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                {choice.label}
              </button>
            ))}
          </div>
          {!filtered.length && (
            <p
              role="status"
              className="px-2.5 py-2 text-sm text-muted-foreground"
            >
              {ru ? "Блоки не найдены." : "No blocks found."}
            </p>
          )}
        </PopoverContent>
      </Popover>
      {!disabled && !open && selection.emptyLine && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-e-0 start-10 truncate text-lg leading-8 text-muted-foreground/75 sm:start-0"
          style={{ top }}
        >
          {placeholder ??
            (ru ? "Начните писать или нажмите /" : "Start writing or press /")}
        </span>
      )}
      {children}
      {mediaError && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {mediaError}
        </p>
      )}
      {onInsertSlides && (
        <input
          ref={slidesInput}
          type="file"
          multiple
          hidden
          disabled={disabled}
          accept={publicationPhotoAccept}
          aria-label={
            ru ? "Выбрать фотографии для карусели" : "Choose carousel photos"
          }
          onChange={(event) => insertMedia(event, "slider")}
        />
      )}
      {onInsertVideo && (
        <input
          ref={videoInput}
          type="file"
          hidden
          disabled={disabled}
          accept={videoTypes.join(",")}
          aria-label={ru ? "Выбрать видео" : "Choose a video"}
          onChange={(event) => insertMedia(event, "video")}
        />
      )}
      {onInsertPhoto && (
        <input
          ref={fileInput}
          type="file"
          hidden
          disabled={disabled}
          accept={publicationPhotoAccept}
          aria-label={ru ? "Выбрать фото" : "Choose a photo"}
          onChange={(event) => insertMedia(event, "image")}
        />
      )}
    </div>
  );
}

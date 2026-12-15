"use client";

import { Button } from "@sps/shared-ui-shadcn/button";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
} from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import {
  ArrowLeft,
  Bold,
  ChevronDown,
  Eye,
  Heading2,
  Image,
  Italic,
  LayoutGrid,
  Link2,
  List,
  LockKeyhole,
  PanelsTopLeft,
  Plus,
  Quote,
  RectangleHorizontal,
  Shapes,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { variant, type IComponentProps } from "./interface";

const products = [
  { id: "design-practice", label: "Практика дизайна · Подписка" },
  { id: "editing-guide", label: "Руководство по редактуре · Разовая покупка" },
  { id: "studio-pass", label: "Абонемент студии · Подписка" },
] satisfies ISearchSelectOption[];

const choices = [
  { id: "public", label: "Открытая статья" },
  { id: "private", label: "Только автору" },
  { id: "paid", label: "По продукту" },
] as const;

const blockTypes = [
  { id: "text", label: "Текст", Icon: Type },
  { id: "slider", label: "Слайды", Icon: PanelsTopLeft },
  { id: "features", label: "Карточки", Icon: LayoutGrid },
  { id: "buttons", label: "Кнопки", Icon: RectangleHorizontal },
  { id: "media", label: "Фото, видео или файл", Icon: Image },
  { id: "logotype", label: "Логотип", Icon: Shapes },
] as const;

type TKind = (typeof blockTypes)[number]["id"];
type TLocale = "ru" | "en";
type TAccess = (typeof choices)[number]["id"];

interface IText {
  title: string;
  summary: string;
  body: string;
}

interface ISection extends IText {
  id: string;
  kind: TKind;
  items: string[];
  removed?: boolean;
}

const blank = { title: "", summary: "", body: "" };
const article = {
  ru: {
    title: "Дизайн-система в работе",
    summary:
      "Как меняются договорённости в команде, когда ими начинают пользоваться каждый день.",
    body: "<p>Документация оживает, когда команда перестаёт считать её финальным артефактом. Вопрос, который мы задаём на каждой встрече: что нужно знать следующему человеку, чтобы принять решение?</p><blockquote><p>Хорошее правило помогает действовать, пока автор правила занят другой работой.</p></blockquote><p>Ниже — три приёма, с которых мы начали.</p>",
  },
  en: {
    title: "A design system in use",
    summary: "What happens when a team starts using its agreements every day.",
    body: "<p>Documentation comes alive when the team stops treating it as a final artifact.</p>",
  },
};

const initialSection: ISection = {
  ...blank,
  id: "initial",
  kind: "text",
  title: "Проверка перед выпуском",
  body: "<p>Перед публикацией мы читаем материал глазами нового участника команды. Затем записываем, какие решения ещё нужно принять и кто за них отвечает.</p>",
  items: [],
};

const field =
  "block w-full min-w-0 resize-none border-0 bg-transparent p-0 text-foreground outline-none placeholder:text-muted-foreground/75 focus-visible:ring-0";

interface IRichField {
  label: string;
  value: string;
  onChange?: (value: string) => void;
}

function RichField({ label, value, onChange }: IRichField) {
  const toolbarId = useId();
  const [isEmpty, setIsEmpty] = useState(!value);
  const editor = useEditor({
    immediatelyRender: false,
    editable: Boolean(onChange),
    extensions: [StarterKit.configure({ link: { openOnClick: false } })],
    content: value,
    onUpdate: ({ editor }) => {
      onChange?.(editor.isEmpty ? "" : editor.getHTML());
      setIsEmpty(editor.isEmpty);
    },
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": label,
        "aria-multiline": "true",
        class:
          "prose dark:prose-invert min-h-20 max-w-none text-lg leading-8 text-foreground outline-none [&_p]:my-4 [&_blockquote]:border-primary/40 [&_blockquote]:text-muted-foreground",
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
    }),
  });
  const commands = editor
    ? [
        {
          label: "Полужирный",
          Icon: Bold,
          active: active?.bold,
          run: () => editor.chain().focus().toggleBold().run(),
        },
        {
          label: "Курсив",
          Icon: Italic,
          active: active?.italic,
          run: () => editor.chain().focus().toggleItalic().run(),
        },
        {
          label: "Подзаголовок",
          Icon: Heading2,
          active: active?.heading,
          run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        },
        {
          label: "Цитата",
          Icon: Quote,
          active: active?.blockquote,
          run: () => editor.chain().focus().toggleBlockquote().run(),
        },
        {
          label: "Список",
          Icon: List,
          active: active?.bulletList,
          run: () => editor.chain().focus().toggleBulletList().run(),
        },
        {
          label: "Ссылка",
          Icon: Link2,
          active: active?.link,
          run: () => {
            const url = window.prompt(
              "Адрес ссылки",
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
    <div className="relative min-w-0">
      {editor && onChange && (
        <BubbleMenu
          editor={editor}
          pluginKey={toolbarId}
          options={{ placement: "top", offset: 10 }}
          role="toolbar"
          aria-label="Форматирование"
          className="flex items-center rounded-xl bg-foreground p-1 text-background shadow-lg"
        >
          {commands.map(({ label, Icon, active, run }) => (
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
              <Icon className="size-4" aria-hidden="true" />
            </button>
          ))}
        </BubbleMenu>
      )}
      {onChange && isEmpty && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute start-0 top-0 text-lg leading-8 text-muted-foreground/75"
        >
          {label}
        </span>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}

export function Component({ empty }: IComponentProps) {
  const [locale, setLocale] = useState<TLocale>("ru");
  const [draft, setDraft] = useState<Record<TLocale, IText>>(
    empty ? { ru: blank, en: blank } : article,
  );
  const [sections, setSections] = useState<ISection[]>(
    empty ? [] : [initialSection],
  );
  const [access, setAccess] = useState<TAccess>(empty ? "public" : "paid");
  const [selected, setSelected] = useState<ISearchSelectOption[]>(
    empty ? [] : products.slice(0, 2),
  );
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const [settings, setSettings] = useState(false);
  const [chooser, setChooser] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const choiceName = useId();
  const languageId = useId();
  const title = draft[locale].title;

  function patchDraft(patch: Partial<IText>) {
    setSaved(false);
    setDraft((current) => ({
      ...current,
      [locale]: { ...current[locale], ...patch },
    }));
  }

  function patchSection(id: string, patch: Partial<ISection>) {
    setSaved(false);
    setSections((current) =>
      current.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    );
  }

  function selectBlock(id: string, kind: TKind) {
    if (id === "new") {
      setSections((current) => [
        ...current,
        {
          ...blank,
          id: crypto.randomUUID(),
          kind,
          items: kind === "text" ? [] : [""],
        },
      ]);
      setSaved(false);
    } else {
      const current = sections.find((section) => section.id === id);
      if (
        current?.kind !== kind &&
        (!current?.items.some(Boolean) ||
          window.confirm("Заменить содержимое блока?"))
      ) {
        patchSection(id, { kind, items: kind === "text" ? [] : [""] });
      }
    }
    setChooser(null);
  }

  function blockChooser(id: string) {
    return (
      chooser === id && (
        <div
          role="group"
          aria-label="Тип блока"
          className="absolute start-0 top-full z-10 mt-2 grid w-64 max-w-[calc(100vw-4rem)] rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          {blockTypes.map(({ Icon, id: kind, label }) => (
            <button
              type="button"
              key={kind}
              className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-muted"
              onClick={() => selectBlock(id, kind)}
            >
              <Icon
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              {label}
            </button>
          ))}
        </div>
      )
    );
  }

  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={empty ? "Новая статья" : "Редактирование статьи"}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="ghost" className="w-auto gap-2 px-2">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Мои публикации
            </Button>
            <span className="hidden border-s border-border ps-3 text-sm text-muted-foreground md:inline">
              Мария Волкова
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={languageId} className="sr-only">
              Язык текста
            </label>
            <select
              id={languageId}
              value={locale}
              onChange={(event) =>
                setLocale(event.currentTarget.value === "en" ? "en" : "ru")
              }
              className="h-10 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
            >
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
            <Button
              type="button"
              variant="outline"
              aria-expanded={settings}
              className="w-auto gap-2"
              onClick={() => setSettings(!settings)}
            >
              <LockKeyhole className="size-4" aria-hidden="true" />
              {choices.find((choice) => choice.id === access)?.label}
              <ChevronDown className="size-3" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-pressed={preview}
              className="w-auto gap-2"
              onClick={() => setPreview(!preview)}
            >
              <Eye className="size-4" aria-hidden="true" />
              {preview ? "К редактированию" : "Предпросмотр"}
            </Button>
            <Button
              type="button"
              className="w-auto"
              onClick={() => setSaved(true)}
            >
              {empty ? "Опубликовать" : "Сохранить"}
            </Button>
          </div>
        </div>
        {settings && (
          <section
            aria-label="Доступ к статье"
            className="ms-auto mt-3 grid w-full max-w-sm gap-4 rounded-2xl border border-border bg-card p-4"
          >
            <fieldset className="grid gap-2 text-sm">
              <legend className="mb-2 font-semibold">Доступ к статье</legend>
              {choices.map(({ id, label }) => (
                <label key={id} className="flex min-h-8 items-center gap-2">
                  <input
                    type="radio"
                    name={choiceName}
                    checked={access === id}
                    disabled={!empty && id === "public"}
                    onChange={() => {
                      setAccess(id);
                      setSaved(false);
                    }}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            {access === "paid" && (
              <SearchMultiSelect
                label="Выбрать продукты"
                searchLabel="Поиск продуктов"
                language="ru"
                selected={selected}
                onChange={(next) => {
                  setSelected(next);
                  setSaved(false);
                }}
                usePage={({ offset, limit, search }) => {
                  const matches = products.filter(({ label }) =>
                    label
                      .toLocaleLowerCase()
                      .includes(search.toLocaleLowerCase()),
                  );
                  return {
                    items: matches.slice(offset, offset + limit),
                    total: matches.length,
                    loading: false,
                    error: false,
                    retry: () => {},
                  };
                }}
              />
            )}
          </section>
        )}
        <div className="mx-auto min-w-0 max-w-[46rem] px-1 pb-20 pt-10 sm:px-8 sm:pt-14">
          {saved && (
            <p role="status" className="mb-4 text-sm text-muted-foreground">
              Изменения сохранены.
            </p>
          )}
          {preview ? (
            <article>
              <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
                {title || "Заголовок статьи"}
              </h1>
              <p className="mt-4 text-xl text-muted-foreground">
                {draft[locale].summary}
              </p>
              {draft[locale].body && (
                <RichField
                  key={locale}
                  label="Текст статьи"
                  value={draft[locale].body}
                />
              )}
            </article>
          ) : (
            <section aria-label="Открытая часть" className="space-y-5">
              <textarea
                aria-label="Заголовок"
                placeholder="Заголовок статьи"
                className={
                  field +
                  " text-4xl font-semibold leading-tight tracking-tight [field-sizing:content] sm:text-5xl"
                }
                rows={1}
                value={title}
                onChange={(event) =>
                  patchDraft({ title: event.currentTarget.value })
                }
              />
              <textarea
                aria-label="Краткое описание"
                placeholder="Краткое описание"
                className={
                  field +
                  " text-xl leading-8 text-muted-foreground [field-sizing:content]"
                }
                rows={1}
                value={draft[locale].summary}
                onChange={(event) =>
                  patchDraft({ summary: event.currentTarget.value })
                }
              />
              <RichField
                key={locale}
                label={
                  access === "public"
                    ? "Начните писать…"
                    : "Напишите вступление…"
                }
                value={draft[locale].body}
                onChange={(body) => patchDraft({ body })}
              />
            </section>
          )}
          {access !== "public" && (
            <section aria-label="Закрытая часть" className="mt-10">
              <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <LockKeyhole className="size-4" aria-hidden="true" />
                {access === "paid"
                  ? "Платное продолжение"
                  : "Закрытое продолжение"}
                <span className="h-px flex-1 bg-border" />
              </div>
              <div className="mt-8 space-y-8">
                {sections.map((section, index) => {
                  if (preview) {
                    return section.removed ? null : (
                      <article key={section.id} className="space-y-3">
                        {section.title && (
                          <h2 className="text-2xl font-semibold">
                            {section.title}
                          </h2>
                        )}
                        {section.body && (
                          <RichField
                            label="Текст продолжения"
                            value={section.body}
                          />
                        )}
                        {section.items.filter(Boolean).map((item, index) => (
                          <p key={index}>{item}</p>
                        ))}
                      </article>
                    );
                  }
                  return section.removed ? (
                    <div
                      key={section.id}
                      className="flex flex-wrap items-center gap-3 border-b border-dashed border-border pb-3 text-sm text-muted-foreground"
                    >
                      Раздел будет удалён при сохранении.
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-auto gap-2"
                        onClick={() =>
                          patchSection(section.id, { removed: false })
                        }
                      >
                        <Undo2 className="size-4" aria-hidden="true" /> Вернуть
                        раздел
                      </Button>
                    </div>
                  ) : (
                    <section
                      key={section.id}
                      aria-label={"Раздел " + (index + 1)}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="relative">
                          <Button
                            type="button"
                            variant="ghost"
                            className="w-auto gap-2 px-2 text-muted-foreground"
                            aria-expanded={chooser === section.id}
                            onClick={() =>
                              setChooser(
                                chooser === section.id ? null : section.id,
                              )
                            }
                          >
                            {
                              blockTypes.find(({ id }) => id === section.kind)
                                ?.label
                            }
                            <ChevronDown
                              className="size-3"
                              aria-hidden="true"
                            />
                          </Button>
                          {blockChooser(section.id)}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Удалить раздел"
                          onClick={() =>
                            patchSection(section.id, { removed: true })
                          }
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                      <input
                        aria-label="Заголовок раздела"
                        placeholder="Заголовок раздела"
                        className={field + " text-2xl font-semibold"}
                        value={section.title}
                        onChange={(event) =>
                          patchSection(section.id, {
                            title: event.currentTarget.value,
                          })
                        }
                      />
                      <RichField
                        key={locale}
                        label="Текст продолжения…"
                        value={section.body}
                        onChange={(body) => patchSection(section.id, { body })}
                      />
                      {section.kind !== "text" && (
                        <div className="grid gap-2 border-s-2 border-border ps-4">
                          {section.items.map((item, index) => (
                            <input
                              key={index}
                              aria-label={"Элемент " + (index + 1)}
                              placeholder={
                                section.kind === "slider"
                                  ? "Заголовок слайда"
                                  : "Название элемента"
                              }
                              className={field + " border-b border-border py-2"}
                              value={item}
                              onChange={(event) =>
                                patchSection(section.id, {
                                  items: section.items.map((value, i) =>
                                    i === index
                                      ? event.currentTarget.value
                                      : value,
                                  ),
                                })
                              }
                            />
                          ))}
                          {section.kind !== "logotype" && (
                            <Button
                              type="button"
                              variant="ghost"
                              className="w-auto justify-self-start gap-2 px-2"
                              onClick={() =>
                                patchSection(section.id, {
                                  items: [...section.items, ""],
                                })
                              }
                            >
                              <Plus className="size-4" aria-hidden="true" />{" "}
                              {section.kind === "slider"
                                ? "Добавить слайд"
                                : "Добавить элемент"}
                            </Button>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
              {!preview && (
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Button
                      type="button"
                      variant="outline"
                      aria-expanded={chooser === "new"}
                      className="w-auto gap-2 rounded-full"
                      onClick={() =>
                        setChooser(chooser === "new" ? null : "new")
                      }
                    >
                      <Plus className="size-4" aria-hidden="true" /> Добавить
                      блок
                    </Button>
                    {blockChooser("new")}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-auto"
                    onClick={() => fileInput.current?.click()}
                  >
                    Загрузить файл
                  </Button>
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    hidden
                    onChange={(event) => {
                      const queued = Array.from(
                        event.currentTarget.files ?? [],
                        ({ name }) => ({ id: crypto.randomUUID(), name }),
                      );
                      setFiles((current) => [...current, ...queued]);
                      setSaved(false);
                      event.currentTarget.value = "";
                    }}
                  />
                </div>
              )}
              {files.length > 0 && (
                <ul
                  aria-label="Приватные вложения"
                  className="mt-4 space-y-2 text-sm"
                >
                  {files.map(({ id, name }) => (
                    <li key={id} className="flex items-center gap-2">
                      {name}
                      {!preview && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={"Удалить файл " + name}
                          onClick={() =>
                            setFiles((current) =>
                              current.filter((file) => file.id !== id),
                            )
                          }
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}

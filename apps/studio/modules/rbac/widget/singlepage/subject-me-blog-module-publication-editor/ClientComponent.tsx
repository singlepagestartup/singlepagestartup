"use client";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@sps/shared-ui-shadcn/popover";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
} from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  Image,
  LayoutGrid,
  LockKeyhole,
  PanelsTopLeft,
  Plus,
  RectangleHorizontal,
  Shapes,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { RichField } from "./RichField";
import {
  variant,
  type IComponentProps,
  type IText,
  type ISection,
} from "./interface";

const defaultProducts = [
  { id: "design-practice", label: "Практика дизайна · Подписка" },
  { id: "editing-guide", label: "Руководство по редактуре · Разовая покупка" },
  { id: "studio-pass", label: "Абонемент студии · Подписка" },
] satisfies ISearchSelectOption[];

const choices = [
  { id: "public", label: "Открытая статья" },
  { id: "private", label: "Закрытое продолжение" },
  { id: "paid", label: "Платное продолжение" },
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

export function Component({
  empty,
  language = "ru",
  initial,
  author,
  photos,
  products: additional = [],
  onSave,
  onBack,
}: IComponentProps) {
  const en = language === "en";
  const products = [...defaultProducts, ...additional];
  const accessNames = {
    public: "Public article",
    private: "Private continuation",
    paid: "Paid continuation",
  };
  const [locale, setLocale] = useState<TLocale>(language);
  const [draft, setDraft] = useState<Record<TLocale, IText>>(
    initial?.draft ?? (empty ? { ru: blank, en: blank } : article),
  );
  const [sections, setSections] = useState<ISection[]>(
    initial?.sections ?? (empty || initial ? [] : [initialSection]),
  );
  const [access, setAccess] = useState<TAccess>(
    initial?.access ?? (empty ? "public" : "paid"),
  );
  const [selected, setSelected] = useState<ISearchSelectOption[]>(
    initial?.selected ?? (empty ? [] : products.slice(0, 2)),
  );
  const [files, setFiles] = useState<{ id: string; name: string }[]>(
    initial?.files ?? [],
  );
  const [chooser, setChooser] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [photoUrls] = useState(() => photos ?? new Map<string, string>());
  const choiceName = useId();
  const languageId = useId();
  const title = draft[locale].title;
  const [error, setError] = useState("");
  const [published, setPublished] = useState(initial?.published ?? !empty);
  function save(publish: boolean) {
    if (!title.trim()) {
      setError(en ? "Enter an article title." : "Введите заголовок статьи.");
      setSaved(false);
      return;
    }
    if (access === "paid" && !selected.length) {
      setError(
        en
          ? "Choose a product for paid access."
          : "Выберите продукт для платного доступа.",
      );
      setSaved(false);
      return;
    }
    const kept = sections.filter((section) => !section.removed);
    setSections(kept);
    setError("");
    setPublished(publish);
    onSave?.({
      draft,
      access,
      published: publish,
      sections: kept,
      selected,
      files,
    });
    setSaved(true);
  }

  useEffect(() => {
    if (photos) return;
    const urls = photoUrls;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [photos, photoUrls]);

  function addPhoto(file: File) {
    const id = `draft:${crypto.randomUUID()}`;
    photoUrls.set(id, URL.createObjectURL(file));
    return id;
  }

  function resolvePhotoSrc(id: string) {
    return photoUrls.get(id);
  }

  function patchDraft(patch: Partial<IText>) {
    setError("");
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

  function selectBlock(id: string, kind: TKind, after?: string) {
    if (id === "new") {
      const section = {
        ...blank,
        id: crypto.randomUUID(),
        kind,
        items: kind === "text" ? [] : [""],
      };
      setSections((current) => {
        const index = current.findIndex(({ id }) => id === after);
        const at = index < 0 ? current.length : index + 1;
        return [...current.slice(0, at), section, ...current.slice(at)];
      });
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
              className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-muted active:bg-border focus-visible:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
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
        title={
          empty
            ? en
              ? "New article"
              : "Новая статья"
            : en
              ? "Edit article"
              : "Редактирование статьи"
        }
      >
        <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                onClick={onBack}
                variant="ghost"
                className="min-h-11 w-auto gap-2 rounded-xl px-0 hover:underline underline-offset-4"
              >
                <ArrowLeft
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                {en ? "My publications" : "Мои публикации"}
              </Button>
              <span className="hidden border-s border-border ps-3 text-sm text-muted-foreground md:inline">
                {author ?? "Мария Волкова"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={languageId} className="sr-only">
                {en ? "Article language" : "Язык текста"}
              </label>
              <select
                id={languageId}
                value={locale}
                onChange={(event) =>
                  setLocale(event.currentTarget.value === "en" ? "en" : "ru")
                }
                className="min-h-12 cursor-pointer rounded-xl border border-input bg-card px-2 text-sm text-foreground hover:border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <option value="ru">Русский</option>
                <option value="en">English</option>
              </select>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={en ? "Article access" : "Доступ к статье"}
                    aria-describedby={choiceName + "-value"}
                    className="min-h-11 w-60 max-w-full justify-between gap-2 rounded-xl"
                  >
                    <LockKeyhole
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span id={choiceName + "-value"}>
                      {en
                        ? accessNames[access]
                        : choices.find((choice) => choice.id === access)?.label}
                    </span>
                    <ChevronDown className="size-3" aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  aria-label={en ? "Article access" : "Доступ к статье"}
                  sideOffset={8}
                  collisionPadding={12}
                  className="grid max-h-[var(--radix-popover-content-available-height)] w-96 max-w-[calc(100vw-1.5rem)] gap-4 overflow-y-auto overscroll-contain rounded-2xl"
                >
                  <fieldset className="grid gap-2 text-sm">
                    <legend className="mb-2 font-semibold">
                      {en ? "Article access" : "Доступ к статье"}
                    </legend>
                    {choices.map(({ id, label }) => (
                      <label
                        key={id}
                        className="flex min-h-8 items-center gap-2"
                      >
                        <input
                          type="radio"
                          name={choiceName}
                          checked={access === id}
                          disabled={
                            !empty &&
                            initial?.access !== "public" &&
                            id === "public"
                          }
                          onChange={() => {
                            setAccess(id);
                            setSaved(false);
                          }}
                        />
                        {en ? accessNames[id] : label}
                      </label>
                    ))}
                  </fieldset>
                  {access === "paid" && (
                    <SearchMultiSelect
                      label={en ? "Select products" : "Выбрать продукты"}
                      searchLabel={en ? "Search products" : "Поиск продуктов"}
                      language={language}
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
                </PopoverContent>
              </Popover>
              <Button
                type="button"
                variant="outline"
                aria-pressed={preview}
                className="min-h-11 w-auto gap-2 rounded-xl aria-pressed:bg-muted"
                onClick={() => setPreview(!preview)}
              >
                <Eye
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                {en
                  ? preview
                    ? "Edit"
                    : "Preview"
                  : preview
                    ? "К редактированию"
                    : "Предпросмотр"}
              </Button>
              {!published && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-auto rounded-xl"
                  onClick={() => save(false)}
                >
                  {en ? "Save draft" : "Сохранить черновик"}
                </Button>
              )}
              <Button
                type="button"
                className="min-h-11 w-auto rounded-xl bg-primary px-5 text-primary-foreground"
                onClick={() => save(true)}
              >
                {published
                  ? en
                    ? "Save"
                    : "Сохранить"
                  : en
                    ? "Publish"
                    : "Опубликовать"}
              </Button>
            </div>
          </div>

          <div className="mx-auto min-w-0 max-w-[46rem] px-1 pb-20 pt-10 sm:px-8 sm:pt-14">
            {error && (
              <p role="alert" className="mb-4 text-sm text-destructive">
                {error}
              </p>
            )}
            {saved && (
              <p role="status" className="mb-4 text-sm text-muted-foreground">
                {published
                  ? en
                    ? "Article published."
                    : "Статья опубликована."
                  : en
                    ? "Draft saved."
                    : "Черновик сохранён."}
              </p>
            )}
            {preview ? (
              <article>
                <h2 className="[overflow-wrap:anywhere] text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
                  {title || "Заголовок статьи"}
                </h2>
                <p className="mt-4 text-xl text-muted-foreground">
                  {draft[locale].summary}
                </p>
                {draft[locale].body && (
                  <RichField
                    key={locale}
                    label="Текст статьи"
                    value={draft[locale].body}
                    resolvePhotoSrc={resolvePhotoSrc}
                  />
                )}
              </article>
            ) : (
              <section aria-label="Открытая часть" className="space-y-5">
                <textarea
                  aria-label={en ? "Title" : "Заголовок"}
                  placeholder={en ? "Article title" : "Заголовок статьи"}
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
                  aria-label={en ? "Summary" : "Краткое описание"}
                  placeholder={en ? "Summary" : "Краткое описание"}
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
                      ? en
                        ? "Start writing…"
                        : "Начните писать…"
                      : en
                        ? "Write an introduction…"
                        : "Напишите вступление…"
                  }
                  value={draft[locale].body}
                  onChange={(body) => patchDraft({ body })}
                  onInsertPhoto={addPhoto}
                  resolvePhotoSrc={resolvePhotoSrc}
                />
              </section>
            )}
            {access !== "public" && (
              <section aria-label="Закрытая часть" className="mt-10">
                <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  <LockKeyhole
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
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
                          <Undo2 className="size-4" aria-hidden="true" />{" "}
                          Вернуть раздел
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
                            variant="destructive-ghost"
                            size="icon"
                            className="size-11 shrink-0 rounded-xl"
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
                          onChange={(body) =>
                            patchSection(section.id, { body })
                          }
                          blockActions={blockTypes
                            .filter(({ id }) => id !== "text")
                            .map(({ id, label, Icon }) => ({
                              Icon,
                              label,
                              run: () => selectBlock("new", id, section.id),
                            }))}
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
                                className={
                                  field + " border-b border-border py-2"
                                }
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
                            variant="destructive-ghost"
                            className="size-11 shrink-0 rounded-xl"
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
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}

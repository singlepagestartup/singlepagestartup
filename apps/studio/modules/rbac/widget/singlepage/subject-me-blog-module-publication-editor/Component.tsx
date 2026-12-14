import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { Input } from "@sps/shared-ui-shadcn/input";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
} from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import { Textarea } from "@sps/shared-ui-shadcn/textarea";
import {
  ArrowLeft,
  FileText,
  FileUp,
  Plus,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { variant, type IComponentProps } from "./interface";

const products = [
  { id: "design-practice", name: "Практика дизайна", type: "Подписка" },
  {
    id: "editing-guide",
    name: "Руководство по редактуре",
    type: "Разовая покупка",
  },
  { id: "studio-pass", name: "Абонемент студии", type: "Подписка" },
].map(({ id, name, type }) => ({ id, name, label: `${name} · ${type}` }));
const accessChoices = [
  {
    id: "public",
    label: "Открытая статья",
    help: "Читатели видят всю открытую часть.",
  },
  {
    id: "private",
    label: "Закрытое продолжение",
    help: "Продолжение доступно только владельцу.",
  },
  {
    id: "paid",
    label: "Платное продолжение",
    help: "Для чтения продолжения достаточно доступа к любому из выбранных продуктов.",
  },
];
const translations = [
  {
    id: "ru",
    label: "Русский",
    title: "Дизайн-система в работе",
    body: "Как наша команда редактирует документацию и пересматривает решения.",
  },
  {
    id: "en",
    label: "Английский",
    title: "A design system in use",
    body: "How our team edits documentation and revisits decisions.",
  },
];

export function Component({ empty }: IComponentProps) {
  const panel = settingsFormStyles.panel + " grid gap-4";
  const editorId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [sections, setSections] = useState([
    {
      id: "initial",
      removed: false,
      title: empty ? "" : "Проверка перед выпуском",
      body: empty
        ? ""
        : "Что мы проверяем перед выпуском и как фиксируем изменения в документации.",
    },
  ]);

  function patchSection(id: string, patch: Partial<(typeof sections)[number]>) {
    setSections((current) =>
      current.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    );
  }
  const [locale, setLocale] = useState("ru");
  const [access, setAccess] = useState(empty ? "public" : "paid");
  const [selected, setSelected] = useState<ISearchSelectOption[]>(
    empty ? [] : products.slice(0, 2),
  );
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);

  function addFiles(files: FileList | null) {
    if (files?.length) {
      const queued = Array.from(files, ({ name }) => ({
        id: crypto.randomUUID(),
        name,
      }));
      setFiles((current) => [...current, ...queued]);
    }
  }

  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={empty ? "Новая статья" : "Редактирование статьи"}
      >
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Профиль автора ·{" "}
              <strong className="text-foreground">Мария Волкова</strong>
            </p>
            <Button
              type="button"
              variant="outline"
              className={settingsFormStyles.secondary}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Мои публикации
            </Button>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)]">
            <section className={panel} aria-label="Открытая часть">
              <div>
                <h3 className={settingsFormStyles.title}>Открытая часть</h3>
                <p className={settingsFormStyles.description}>
                  {access === "public"
                    ? "Заголовок, краткое описание и текст статьи доступны всем после публикации."
                    : "Заголовок, краткое описание и введение доступны всем после публикации."}
                </p>
              </div>
              <div
                className="inline-flex w-fit flex-wrap rounded-md bg-muted p-1"
                role="group"
                aria-label="Язык текста"
              >
                {translations.map((translation) => (
                  <Button
                    type="button"
                    key={translation.id}
                    size="sm"
                    variant="ghost"
                    aria-pressed={locale === translation.id}
                    onClick={() => setLocale(translation.id)}
                    className="w-auto rounded-sm px-3 py-1.5 text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
                  >
                    {translation.label}
                  </Button>
                ))}
              </div>
              {translations.map((translation) => (
                <div
                  key={translation.id}
                  className="grid min-w-0 gap-4"
                  hidden={translation.id !== locale}
                >
                  <label className={settingsFormStyles.label}>
                    Заголовок
                    <Input
                      className={settingsFormStyles.field}
                      defaultValue={empty ? "" : translation.title}
                    />
                  </label>
                  <label className={settingsFormStyles.label}>
                    Краткое описание
                    <Textarea
                      className={settingsFormStyles.textarea + " min-h-20"}
                    />
                  </label>
                  <label className={settingsFormStyles.label}>
                    {access === "public" ? "Текст статьи" : "Введение"}
                    <Textarea
                      className={settingsFormStyles.textarea}
                      rows={5}
                      defaultValue={empty ? "" : translation.body}
                    />
                  </label>
                </div>
              ))}
            </section>
            <fieldset className={panel}>
              <legend className="sr-only">Доступ к статье</legend>
              <h3 className={settingsFormStyles.title}>Доступ к статье</h3>
              <div className="grid gap-2">
                {accessChoices.map((choice) => (
                  <label
                    key={choice.id}
                    className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm has-checked:border-primary/40 has-checked:bg-primary/5 has-disabled:cursor-not-allowed has-disabled:opacity-70"
                  >
                    <input
                      type="radio"
                      name={editorId}
                      className="mt-0.5 size-4 accent-primary"
                      checked={access === choice.id}
                      disabled={!empty && choice.id === "public"}
                      onChange={() => setAccess(choice.id)}
                    />
                    <span className="grid gap-1">
                      <span className="font-semibold">{choice.label}</span>
                      <span className="text-muted-foreground">
                        {choice.help}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              {access === "paid" && (
                <div className="grid min-w-0 gap-3 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold">
                      Продукты для доступа
                    </h4>
                    <span
                      role="status"
                      className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground"
                    >
                      Выбрано {selected.length}
                    </span>
                  </div>
                  <SearchMultiSelect
                    label="Выбрать продукты"
                    searchLabel="Поиск продуктов"
                    language="ru"
                    selected={selected}
                    onChange={setSelected}
                    renderSelected={({ id }) => (
                      <span className="truncate">
                        {products.find((product) => product.id === id)?.name}
                      </span>
                    )}
                    usePage={({ offset, limit, search }) => {
                      const term = search.toLowerCase();
                      const matches = products.filter(({ id, label }) =>
                        `${id} ${label}`.toLowerCase().includes(term),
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
                </div>
              )}
            </fieldset>
          </div>
          {access !== "public" && (
            <section
              className={panel + " lg:max-w-4xl"}
              aria-label="Закрытая часть"
            >
              <div>
                <h3 className={settingsFormStyles.title}>Закрытая часть</h3>
                <p className={settingsFormStyles.description}>
                  Этот текст хранится отдельно от открытой части статьи.
                </p>
              </div>
              {sections.map((section, index) =>
                section.removed ? (
                  <div
                    key={section.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-2 text-sm text-muted-foreground"
                  >
                    <span className="min-w-0 break-words">
                      Раздел {index + 1} будет удалён при сохранении.
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        patchSection(section.id, { removed: false })
                      }
                    >
                      <Undo2 aria-hidden="true" className="size-4" />
                      Вернуть раздел
                    </Button>
                  </div>
                ) : (
                  <fieldset
                    key={section.id}
                    className="grid min-w-0 gap-3 rounded-xl border border-border p-3 sm:p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold">
                        Продолжение статьи
                        {sections.length > 1 ? " " + (index + 1) : ""}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          if (!section.body && !section.title)
                            setSections((current) =>
                              current.filter((item) => item.id !== section.id),
                            );
                          else patchSection(section.id, { removed: true });
                        }}
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                        Удалить раздел
                      </Button>
                    </div>
                    <label className={settingsFormStyles.label}>
                      Заголовок раздела
                      <Input
                        className={settingsFormStyles.field}
                        value={section.title}
                        onChange={(event) =>
                          patchSection(section.id, {
                            title: event.currentTarget.value,
                          })
                        }
                      />
                    </label>
                    <label className={settingsFormStyles.label}>
                      Продолжение статьи
                      <Textarea
                        className={settingsFormStyles.textarea}
                        rows={5}
                        value={section.body}
                        onChange={(event) =>
                          patchSection(section.id, {
                            body: event.currentTarget.value,
                          })
                        }
                      />
                    </label>
                  </fieldset>
                ),
              )}
              <Button
                type="button"
                variant="outline"
                className={settingsFormStyles.secondary + " justify-self-start"}
                onClick={() => {
                  const id = crypto.randomUUID();
                  setSections((current) => [
                    ...current,
                    { id, removed: false, title: "", body: "" },
                  ]);
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                Добавить раздел
              </Button>
              <section
                className="grid min-w-0 gap-3"
                aria-label="Приватные вложения"
              >
                <div className="grid gap-1">
                  <h4 className="text-sm font-semibold">Приватные вложения</h4>
                  <p className="text-sm text-muted-foreground">
                    Файлы будут доступны по тем же правилам, что и закрытая
                    часть.
                  </p>
                </div>
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/30 p-3 sm:px-4"
                  onDragOver={(event) => {
                    if (event.dataTransfer.types.includes("Files"))
                      event.preventDefault();
                  }}
                  onDrop={(event) => {
                    if (!event.dataTransfer.files.length) return;
                    event.preventDefault();
                    addFiles(event.dataTransfer.files);
                  }}
                >
                  <span className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span className="grid size-9 place-items-center rounded-lg border border-border bg-background text-foreground">
                      <FileUp aria-hidden="true" className="size-4" />
                    </span>
                    Перетащите файлы сюда
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    className={settingsFormStyles.secondary}
                    onClick={() => fileInput.current?.click()}
                  >
                    Выбрать вложения
                  </Button>
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    hidden
                    onChange={(event) => {
                      addFiles(event.currentTarget.files);
                      event.currentTarget.value = "";
                    }}
                  />
                </div>
                {files.length > 0 && (
                  <ul className="grid gap-2">
                    {files.map((file) => (
                      <li
                        key={file.id}
                        className="flex min-w-0 items-center gap-2"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-card p-2 text-sm font-medium">
                          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted">
                            <FileText aria-hidden="true" className="size-4" />
                          </span>
                          <span className="truncate">{file.name}</span>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-11 rounded-xl"
                          aria-label={`Убрать из загрузки «${file.name}»`}
                          onClick={() =>
                            setFiles((current) =>
                              current.filter(({ id }) => id !== file.id),
                            )
                          }
                        >
                          <X aria-hidden="true" className="size-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </section>
          )}
          <div className="flex justify-end">
            <Button type="button" className={settingsFormStyles.primary}>
              {empty ? "Опубликовать статью" : "Сохранить изменения"}
            </Button>
          </div>
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}

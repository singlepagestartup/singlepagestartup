"use client";

import { useId, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  FilePlus2,
  Link2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button, Input, Textarea } from "@sps/shared-ui-shadcn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import {
  publicationMaterialLimits as limits,
  type IPublicationMaterial,
  type IPublicationMaterialItem,
  type IPublicationMaterialButton,
} from "@sps/website-builder/models/widget/sdk/model";
import type { ISelectedFile } from "./Attachments";
import { DraftFile } from "./PublicationPreview";

interface IAttachments {
  language: string;
  selected: ISelectedFile[];
  saved: IPublicationFile[];
  locked: boolean;
  onSelect: (files: ISelectedFile[]) => void;
}

interface IMaterialEditorProps extends IAttachments {
  locale: "ru" | "en";
  material: IPublicationMaterial;
  onChange: (value: IPublicationMaterial) => void;
}

interface IFilePickerProps {
  library: IAttachments;
  value?: string;
  onChange: (value?: string) => void;
}

export function replaceMaterialFile<
  T extends IPublicationMaterial | undefined | null,
>(material: T, oldId: string, newId: string): T {
  if (!material) return material;
  function replace<U extends { fileStorageModuleFileId?: string }>(item: U) {
    return item.fileStorageModuleFileId === oldId
      ? { ...item, fileStorageModuleFileId: newId || undefined }
      : item;
  }
  return {
    ...material,
    items: material.items.map((item) => ({
      ...replace(item),
      ...(item.buttons ? { buttons: item.buttons.map(replace) } : {}),
    })),
  };
}

const small =
  "min-h-10 rounded-xl px-3 text-sm text-muted-foreground hover:text-foreground";
const bare =
  "min-w-0 w-full border-transparent bg-transparent px-1 shadow-none placeholder:text-muted-foreground/70 focus-visible:ring-1 focus-visible:ring-ring";

function FilePicker({ library, value, onChange }: IFilePickerProps) {
  const { language, selected, saved, locked, onSelect } = library;
  const ru = language === "ru";
  const id = useId();
  const options = [
    ...saved,
    ...selected.map(({ file, id }) => ({ id, name: file.name })),
  ];
  const found = options.some((option) => option.id === value);
  return (
    <div className="grid min-w-0 gap-2">
      {value && found && (
        <DraftFile
          language={language}
          id={value}
          saved={saved}
          selected={selected}
        />
      )}
      {value && !found && (
        <p role="alert" className="text-sm text-destructive">
          {ru
            ? "Файл удалён из вложений. Выберите другой."
            : "Attachment removed. Choose another file."}
        </p>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <label
          htmlFor={id}
          className={
            small +
            " relative inline-flex cursor-pointer items-center gap-2 hover:bg-muted focus-within:ring-2 focus-within:ring-ring"
          }
        >
          <FilePlus2 aria-hidden className="size-4" />
          {ru
            ? value
              ? "Заменить файл"
              : "Загрузить файл"
            : value
              ? "Replace file"
              : "Upload file"}
          <input
            id={id}
            type="file"
            className="sr-only"
            disabled={locked}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file || locked) return;
              const fileId = crypto.randomUUID();
              onSelect([{ file, id: fileId }]);
              onChange(fileId);
            }}
          />
        </label>
        {options.length > 0 && (
          <Select
            disabled={locked}
            value={found ? value : ""}
            onValueChange={onChange}
          >
            <SelectTrigger
              aria-label={
                ru ? "Выбрать вложение статьи" : "Choose article attachment"
              }
              className="max-w-full flex-1 basis-40 truncate rounded-xl border-border text-sm shadow-none"
            >
              <SelectValue
                placeholder={
                  ru ? "Из вложений статьи" : "From article attachments"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {options.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {value && (
          <Button
            disabled={locked}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={ru ? "Убрать файл из блока" : "Remove file from block"}
            onClick={() => onChange(undefined)}
          >
            <X className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

interface ILinkFieldsProps {
  library: IAttachments;
  locale: "en" | "ru";
  item: IPublicationMaterialItem;
  onChange: (item: IPublicationMaterialButton) => void;
}

function LinkFields({ library, locale, item, onChange }: ILinkFieldsProps) {
  const ru = library.language === "ru";
  const next = {
    title: item.title ?? {},
    url: item.url ?? "",
    fileStorageModuleFileId: item.fileStorageModuleFileId,
  };
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap gap-2">
        <Input
          lang={locale}
          aria-label={ru ? "Текст кнопки" : "Button label"}
          placeholder={ru ? "Текст кнопки" : "Button label"}
          className="min-h-11 w-full min-w-0 flex-1 basis-32 rounded-xl border-transparent bg-primary px-4 font-medium text-primary-foreground shadow-none placeholder:text-primary-foreground/70"
          maxLength={limits.title}
          value={item.title?.[locale] ?? ""}
          onChange={(event) =>
            onChange({
              ...next,
              title: { ...item.title, [locale]: event.target.value },
            })
          }
        />
        <UrlInput
          language={library.language}
          value={item.url}
          onChange={(url) => onChange({ ...next, url })}
        />
      </div>
      <FilePicker
        library={library}
        value={item.fileStorageModuleFileId}
        onChange={(fileStorageModuleFileId) =>
          onChange({ ...next, fileStorageModuleFileId })
        }
      />
    </div>
  );
}

function UrlInput({
  language,
  value,
  onChange,
}: {
  language: string;
  value?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-[2] basis-44 items-center gap-2 text-muted-foreground">
      <Link2 aria-hidden className="size-4 shrink-0" />
      <Input
        aria-label={language === "ru" ? "Адрес ссылки" : "Link URL"}
        inputMode="url"
        maxLength={limits.url}
        placeholder="https://"
        className={bare + " text-sm"}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function MaterialEditor(props: IMaterialEditorProps) {
  const { material, language, locale, locked, onChange } = props;
  const { items, kind } = material;
  const [page, setPage] = useState(0);
  const [pendingRemoval, setPendingRemoval] = useState<number>();
  const current = Math.min(page, items.length - 1);
  const ru = language === "ru";
  const slider = kind === "slider";
  const many = slider || kind === "features" || kind === "buttons";
  const count = items.reduce(
    (sum, item) => sum + 1 + (item.buttons?.length ?? 0),
    0,
  );
  const itemLabel = slider
    ? ru
      ? "Слайд"
      : "Slide"
    : kind === "features"
      ? ru
        ? "Карточка"
        : "Card"
      : ru
        ? "Кнопка"
        : "Button";
  const add = slider
    ? ru
      ? "Добавить слайд"
      : "Add slide"
    : kind === "features"
      ? ru
        ? "Добавить карточку"
        : "Add card"
      : ru
        ? "Добавить кнопку"
        : "Add button";
  const change = (next: IPublicationMaterialItem[], page: number) => {
    setPendingRemoval(undefined);
    setPage(Math.max(0, page));
    onChange({ kind, items: next });
  };
  function renderItem(item: IPublicationMaterialItem, index: number) {
    const patch = (part: Partial<IPublicationMaterialItem>) =>
      onChange({
        kind,
        items: items.map((entry, i) =>
          i === index ? { ...entry, ...part } : entry,
        ),
      });
    const move = (step: number) => {
      const next = items.slice();
      next.splice(index, 1);
      next.splice(index + step, 0, item);
      change(next, index + step);
    };
    const label = itemLabel + " " + (index + 1);
    const links = item.buttons ?? [];
    return (
      <div
        key={index}
        className={
          kind === "features"
            ? "min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5"
            : "min-w-0 space-y-3"
        }
      >
        {many && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-auto text-sm font-medium text-muted-foreground">
              {label}
            </span>
            {items.length > 1 && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={(ru ? "Поднять" : "Move up") + " · " + label}
                  disabled={!index}
                  onClick={() => move(-1)}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={(ru ? "Опустить" : "Move down") + " · " + label}
                  disabled={index === items.length - 1}
                  onClick={() => move(1)}
                >
                  <ArrowDown className="size-4" />
                </Button>
                {pendingRemoval === index ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPendingRemoval(undefined)}
                    >
                      {ru ? "Отмена" : "Cancel"}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() =>
                        change(
                          items.filter((_, i) => i !== index),
                          index - 1,
                        )
                      }
                    >
                      {ru ? "Удалить" : "Delete"}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={(ru ? "Удалить" : "Remove") + " · " + label}
                    onClick={() => setPendingRemoval(index)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </>
            )}
          </div>
        )}
        {kind === "buttons" ? (
          <LinkFields
            item={item}
            locale={locale}
            library={props}
            onChange={patch}
          />
        ) : (
          <>
            <FilePicker
              library={props}
              value={item.fileStorageModuleFileId}
              onChange={(fileStorageModuleFileId) =>
                patch({ fileStorageModuleFileId })
              }
            />
            {kind !== "media" && (
              <Input
                lang={locale}
                maxLength={limits.title}
                aria-label={ru ? "Название элемента" : "Item title"}
                placeholder={ru ? "Название" : "Title"}
                className={
                  bare +
                  " h-auto text-xl font-semibold leading-tight tracking-tight md:text-xl"
                }
                value={item.title?.[locale] ?? ""}
                onChange={(event) =>
                  patch({
                    title: { ...item.title, [locale]: event.target.value },
                  })
                }
              />
            )}
            {(slider || kind === "features") && (
              <Textarea
                lang={locale}
                maxLength={limits.description}
                aria-label={ru ? "Текст элемента" : "Item text"}
                placeholder={ru ? "Добавьте описание…" : "Add a description…"}
                className={
                  bare +
                  " field-sizing-content min-h-16 resize-y text-base leading-7 md:text-base"
                }
                value={item.description?.[locale] ?? ""}
                onChange={(event) =>
                  patch({
                    description: {
                      ...item.description,
                      [locale]: event.target.value,
                    },
                  })
                }
              />
            )}
            {(slider || kind === "logotype") && (
              <UrlInput
                language={language}
                value={item.url}
                onChange={(value) => patch({ url: value || undefined })}
              />
            )}
            {(slider || kind === "features") && (
              <>
                {links.map((link, pos) => (
                  <div
                    key={pos}
                    className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-1"
                  >
                    <LinkFields
                      library={props}
                      locale={locale}
                      item={link}
                      onChange={(value) =>
                        patch({
                          buttons: links.map((other, i) =>
                            i === pos ? value : other,
                          ),
                        })
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={
                        (ru ? "Удалить кнопку" : "Remove button") +
                        " " +
                        (pos + 1)
                      }
                      onClick={() =>
                        patch({
                          buttons:
                            links.length === 1
                              ? undefined
                              : links.filter((_, i) => pos !== i),
                        })
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  className={small}
                  disabled={
                    links.length >= limits.buttonsPerItem ||
                    count >= limits.total
                  }
                  onClick={() =>
                    patch({ buttons: [...links, { title: {}, url: "" }] })
                  }
                >
                  <Plus className="size-4" />
                  {ru ? "Добавить кнопку" : "Add button"}
                </Button>
              </>
            )}
          </>
        )}
      </div>
    );
  }
  return (
    <fieldset
      disabled={locked}
      className={
        kind === "features"
          ? "@container min-w-0 space-y-3"
          : "min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-6"
      }
    >
      {kind === "features" ? (
        <div
          className={
            items.length > 1
              ? "grid min-w-0 gap-4 @lg:grid-cols-2"
              : "grid min-w-0"
          }
        >
          {items.map(renderItem)}
        </div>
      ) : slider && items.length ? (
        renderItem(items[current], current)
      ) : (
        items.map(renderItem)
      )}
      {many && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="ghost"
            className={small + " mr-auto"}
            disabled={items.length >= limits.items || count >= limits.total}
            onClick={() => change([...items, {}], items.length)}
          >
            <Plus className="size-4" />
            {add}
          </Button>
          {slider && items.length > 1 && (
            <>
              <span className="text-sm text-muted-foreground tabular-nums">
                {current + 1} / {items.length}
              </span>
              <Button
                type="button"
                variant="outline"
                className="size-11 rounded-full"
                aria-label={ru ? "Предыдущий слайд" : "Previous slide"}
                disabled={!current}
                onClick={() => setPage(current - 1)}
              >
                <ArrowLeft className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="size-11 rounded-full"
                aria-label={ru ? "Следующий слайд" : "Next slide"}
                disabled={current === items.length - 1}
                onClick={() => setPage(current + 1)}
              >
                <ArrowRight className="size-4" />
              </Button>
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}

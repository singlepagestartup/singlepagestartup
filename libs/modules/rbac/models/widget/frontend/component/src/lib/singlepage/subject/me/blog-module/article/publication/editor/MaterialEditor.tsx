"use client";

import {
  isPublicationPhotoFile,
  publicationPhotoAccept,
} from "@sps/file-storage/models/file/sdk/model";

import { PhotoCarousel } from "@sps/shared-ui-shadcn/tiptap";
import { memo, useCallback, useId, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  FilePlus2,
  ImagePlus,
  Link2,
  Plus,
  Replace,
  Trash2,
  X,
} from "lucide-react";
import { Button, Input, Textarea } from "@sps/shared-ui-shadcn";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import {
  publicationMaterialFileIds,
  isPublicationGallery,
  publicationMaterialLimits as limits,
  type IPublicationMaterial,
  type IPublicationMaterialItem,
  type IPublicationMaterialButton,
} from "@sps/website-builder/models/widget/sdk/model";
import { getFilePreviewKind } from "@sps/shared-frontend-client-utils";
import { publicationText } from "../dictionary";
import type { ISelectedFile } from "./DraftFile";
import { DraftFile } from "./DraftFile";

interface IAttachments {
  language: string;
  selected: ISelectedFile[];
  saved: IPublicationFile[];
  locked: boolean;
  downloadName?: string;
  onSelect: (files: ISelectedFile[]) => void;
}

export type TFileBlock = "photo" | "video" | "file";
export const blockAccept = {
  photo: publicationPhotoAccept,
  video: "video/mp4,video/webm",
  file: "",
};

export function fileBlockKind(file: { name: string; mimeType?: string }) {
  const kind = getFilePreviewKind(file);
  return kind === "image" ? "photo" : kind === "video" ? "video" : "file";
}

export function fileSelectionError(
  files: File[],
  kind: TFileBlock,
  language: string,
) {
  const text = publicationText(language);
  if (kind === "file") return undefined;
  if (files.length > limits.items)
    return text.tooManyPhotos.replace("{count}", String(limits.items));
  const videoTypes = blockAccept.video.split(",");
  if (
    files.some(
      (file) =>
        (kind === "photo"
          ? !isPublicationPhotoFile(file)
          : file.type && !videoTypes.includes(file.type)) ||
        fileBlockKind({ name: file.name, mimeType: file.type }) !== kind,
    )
  ) {
    return kind === "photo" ? text.choosePhoto : text.chooseVideo;
  }
  return undefined;
}

interface IMaterialEditorProps extends IAttachments {
  caption?: IPublicationMaterialItem["description"];
  fileKind?: TFileBlock;
  locale: "ru" | "en";
  material: IPublicationMaterial;
  onChange: (value: IPublicationMaterial) => void;
  onRemove: () => void;
}

interface IFilePickerProps {
  fileKind?: TFileBlock;
  slide?: boolean;
  library: IAttachments;
  value?: string;
  onChange: (value?: string) => void;
}

export function replaceMaterialFile<
  T extends IPublicationMaterial | undefined | null,
>(material: T, oldId: string, newId: string): T {
  if (!material || !publicationMaterialFileIds(material).has(oldId))
    return material;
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

function FilePicker({
  library,
  value,
  onChange,
  fileKind,
  slide,
}: IFilePickerProps) {
  const { language, selected, saved, locked, onSelect } = library;
  const ru = language === "ru";
  const id = useId();
  const [error, setError] = useState<string>();
  const found =
    value?.startsWith("/public/") ||
    saved.some((option) => option.id === value) ||
    selected.some((option) => option.id === value);
  return (
    <div className="grid min-w-0 gap-2">
      {value && found && (
        <DraftFile
          language={language}
          id={value}
          downloadOnly={fileKind === "file"}
          name={library.downloadName}
          saved={saved}
          selected={selected}
        />
      )}
      {value && !found && (
        <p role="alert" className="text-sm text-destructive">
          {ru
            ? "Файл недоступен. Загрузите его заново."
            : "File unavailable. Upload it again."}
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
            accept={fileKind ? blockAccept[fileKind] : undefined}
            id={id}
            type="file"
            className="sr-only"
            disabled={locked}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file || locked) return;
              const message =
                fileKind && fileSelectionError([file], fileKind, language);
              setError(message);
              if (message) return;
              const fileId = crypto.randomUUID();
              onSelect([
                {
                  file,
                  id: fileId,
                  purpose: fileKind === "file" ? "download" : "material",
                },
              ]);
              onChange(fileId);
            }}
          />
        </label>
        {error && (
          <span role="alert" className="text-sm text-destructive">
            {error}
          </span>
        )}
        {value && !slide && (
          <Button
            disabled={locked}
            type="button"
            variant="ghost"
            size="icon"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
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
    relationId: item.relationId,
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

function itemKeys(item: IPublicationMaterialItem) {
  return {
    id: item.relationId ?? crypto.randomUUID(),
    buttons: (item.buttons ?? []).map(
      (button) => button.relationId ?? crypto.randomUUID(),
    ),
  };
}

interface IPhotoRowProps extends Pick<
  IMaterialEditorProps,
  "language" | "locale" | "saved" | "selected" | "locked"
> {
  item: IPublicationMaterialItem;
  index: number;
  onReplace: (index: number, files: File[]) => void;
  onUpdate: (index: number, item?: IPublicationMaterialItem) => void;
}

const PhotoRow = memo(function PhotoRow({
  language,
  locale,
  saved,
  selected,
  locked,
  item,
  index,
  onReplace,
  onUpdate,
}: IPhotoRowProps) {
  const ru = language === "ru";
  const text = publicationText(language);
  const { replaceFile: replace, deleteFile: remove } = text;
  const picker = useRef<HTMLInputElement>(null);
  const id = item.fileStorageModuleFileId!;
  const found =
    id.startsWith("/public/") ||
    saved.some((option) => option.id === id) ||
    selected.some((option) => option.id === id);
  return (
    <div
      role="group"
      aria-label={text.photoPosition.replace("{number}", String(index + 1))}
      {...(item.relationId && {
        "data-module": "website-builder",
        "data-relation": "widgets-to-file-storage-module-files",
        "data-id": item.relationId,
        "data-variant": "publication-private",
      })}
      className="group/photo grid min-w-0 gap-1"
    >
      <div className="relative min-h-12 min-w-0">
        {found ? (
          <DraftFile
            key={id}
            id={id}
            language={language}
            saved={saved}
            selected={selected}
          />
        ) : (
          <p role="alert" className="pe-24 text-sm text-destructive">
            {ru
              ? "Файл недоступен. Загрузите его заново."
              : "File unavailable. Upload it again."}
          </p>
        )}
        <div className="absolute end-2 top-2 z-10 flex items-center gap-0.5 rounded-full border border-border bg-background p-1 shadow-sm transition-opacity lg:pointer-events-none lg:opacity-0 lg:group-hover/photo:pointer-events-auto lg:group-hover/photo:opacity-100 lg:group-focus-within/photo:pointer-events-auto lg:group-focus-within/photo:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
          <input
            ref={picker}
            type="file"
            hidden
            accept={blockAccept.photo}
            aria-label={replace}
            disabled={locked}
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              onReplace(index, files);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 rounded-full"
            disabled={locked}
            aria-label={replace + " " + (index + 1)}
            title={replace}
            onClick={() => picker.current?.click()}
          >
            <Replace aria-hidden className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={locked}
            aria-label={remove}
            title={remove}
            onClick={() => onUpdate(index)}
          >
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </div>
      </div>
      <input
        aria-label={text.photoDescription}
        placeholder={text.photoDescription}
        lang={locale}
        value={item.description?.[locale] ?? ""}
        maxLength={300}
        disabled={locked}
        onChange={(event) =>
          onUpdate(index, {
            ...item,
            description: {
              ...item.description,
              [locale]: event.currentTarget.value,
            },
          })
        }
        className="min-w-0 w-full border-0 bg-transparent py-1 text-sm text-muted-foreground outline-none focus-visible:underline"
      />
    </div>
  );
});

function PhotoList({
  material,
  caption,
  language,
  locale,
  saved,
  selected,
  locked,
  onSelect,
  onChange,
}: IMaterialEditorProps) {
  const [error, setError] = useState<string>();
  const picker = useRef<HTMLInputElement>(null);
  const text = publicationText(language);
  const items = material.items;
  // Older articles kept the first caption on the Widget. Carry it onto its own file link on edit.
  const photos = useMemo(
    () =>
      items.map((item, index) =>
        index === 0 &&
        !item.description &&
        caption &&
        Object.values(caption).some(Boolean)
          ? { ...item, description: caption }
          : item,
      ),
    [items, caption],
  );
  const update = useCallback(
    (index: number, item?: IPublicationMaterialItem) => {
      if (locked) {
        return;
      }
      setError(undefined);
      const next = photos.slice();
      if (item) {
        next[index] = item;
      } else {
        next.splice(index, 1);
      }
      onChange({ kind: "media", items: next });
    },
    [locked, onChange, photos],
  );
  const choose = useCallback(
    (index: number, files: File[]) => {
      if (locked || !files.length) {
        return;
      }
      const append = index === photos.length;
      const issue =
        append && photos.length + files.length > limits.items
          ? text.tooManyPhotos.replace("{count}", String(limits.items))
          : fileSelectionError(files, "photo", language);
      setError(issue);
      if (issue) {
        return;
      }
      const selectedFiles = files.map((file) => ({
        id: crypto.randomUUID(),
        file,
        purpose: "material" as const,
      }));
      onSelect(selectedFiles);
      if (append) {
        onChange({
          kind: "media",
          items: [
            ...photos,
            ...selectedFiles.map(({ id }) => ({ fileStorageModuleFileId: id })),
          ],
        });
      } else {
        update(index, {
          ...photos[index],
          fileStorageModuleFileId: selectedFiles[0].id,
        });
      }
    },
    [language, locked, onChange, onSelect, photos, text.tooManyPhotos, update],
  );
  return (
    <fieldset disabled={locked} className="grid min-w-0 gap-3">
      {photos.map((item, index) => (
        <PhotoRow
          key={item.relationId ?? item.fileStorageModuleFileId}
          item={item}
          index={index}
          language={language}
          locale={locale}
          saved={saved}
          selected={selected}
          locked={locked}
          onUpdate={update}
          onReplace={choose}
        />
      ))}
      <input
        ref={picker}
        type="file"
        hidden
        multiple
        accept={blockAccept.photo}
        disabled={locked}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          choose(photos.length, files);
        }}
      />
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
      <Button
        type="button"
        variant="outline"
        className="w-full gap-2 rounded-xl border-dashed text-muted-foreground"
        disabled={locked || photos.length >= limits.items}
        onClick={() => picker.current?.click()}
      >
        <ImagePlus aria-hidden className="size-4" />
        {text.addPhoto}
      </Button>
    </fieldset>
  );
}

export function MaterialEditor(props: IMaterialEditorProps) {
  const {
    material,
    language,
    saved,
    selected,
    locked,
    onSelect,
    onChange,
    onRemove,
  } = props;
  const [error, setError] = useState<string>();
  if (material.kind === "media" && props.fileKind === "photo") {
    return <PhotoList {...props} />;
  }
  if (!isPublicationGallery(material)) return <MaterialFields {...props} />;
  const photos = material.items.map((item) => item.fileStorageModuleFileId!);
  return (
    <fieldset disabled={locked} className="min-w-0">
      <PhotoCarousel
        language={language}
        photos={photos}
        renderPhoto={(id, label) => (
          <div
            className="size-full [&_img]:size-full [&_img]:object-contain [&_button]:size-full"
            aria-label={label}
          >
            <DraftFile
              key={id}
              slide
              saved={saved}
              selected={selected}
              id={id}
              language={language}
            />
          </div>
        )}
        edit={{
          remove: onRemove,
          insert: (files) => {
            const issue =
              photos.length + files.length > limits.items
                ? publicationText(language).tooManyPhotos.replace(
                    "{count}",
                    String(limits.items),
                  )
                : fileSelectionError(files, "photo", language);
            setError(issue);
            if (issue) return;
            const added = files.map((file) => ({
              file,
              id: crypto.randomUUID(),
              purpose: "material" as const,
            }));
            onSelect(added);
            return added.map(({ id }) => id);
          },
          update: (ids) =>
            onChange({
              kind: "slider",
              items: ids.map(
                (fileStorageModuleFileId) =>
                  material.items.find(
                    (item) =>
                      item.fileStorageModuleFileId === fileStorageModuleFileId,
                  ) ?? { fileStorageModuleFileId },
              ),
            }),
        }}
      />
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </fieldset>
  );
}

function MaterialFields(props: IMaterialEditorProps) {
  const { material, language, locale, locked, onChange } = props;
  const { items, kind } = material;
  const [keys, setKeys] = useState(() => items.map(itemKeys));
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
  const change = (
    next: IPublicationMaterialItem[],
    page: number,
    nextKeys: typeof keys,
  ) => {
    setKeys(nextKeys);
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
      const nextKeys = keys.slice();
      const [moved] = nextKeys.splice(index, 1);
      nextKeys.splice(index + step, 0, moved);
      change(next, index + step, nextKeys);
    };
    const label = itemLabel + " " + (index + 1);
    const links = item.buttons ?? [];
    const key = keys[index];
    const changeLinks = (
      buttons: IPublicationMaterialButton[] | undefined,
      buttonKeys: string[],
    ) => {
      setKeys((previous) =>
        previous.map((entry, i) =>
          i === index ? { ...entry, buttons: buttonKeys } : entry,
        ),
      );
      patch({ buttons });
    };
    return (
      <div
        key={key.id}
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
                          keys.filter((_, i) => i !== index),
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
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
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
              fileKind={props.fileKind}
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
                    key={key.buttons[pos]}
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
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      aria-label={
                        (ru ? "Удалить кнопку" : "Remove button") +
                        " " +
                        (pos + 1)
                      }
                      onClick={() =>
                        changeLinks(
                          links.length === 1
                            ? undefined
                            : links.filter((_, i) => pos !== i),
                          key.buttons.filter((_, i) => pos !== i),
                        )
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
                    changeLinks(
                      [...links, { title: {}, url: "" }],
                      [...key.buttons, crypto.randomUUID()],
                    )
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
        kind === "features" || kind === "media"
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
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            className={small + " mr-auto"}
            disabled={items.length >= limits.items || count >= limits.total}
            onClick={() =>
              change([...items, {}], items.length, [...keys, itemKeys({})])
            }
          >
            <Plus className="size-4" /> {add}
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

"use client";

import { useId, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { ImagePlus, Upload } from "lucide-react";
import { Button, Input } from "@sps/shared-ui-shadcn";
import { Component as FileStorageFile } from "@sps/file-storage/models/file/frontend/component";
import { api as files } from "@sps/file-storage/models/file/sdk/client";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
import { api as pageFiles } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/client";
import type { ISeoCoverSource } from "@sps/host/models/page/sdk/model";
import type { IModel as IPageFile } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/model";
import { getFilePreviewUrl } from "@sps/shared-frontend-client-utils";
import { getLocalizedAlternativeText } from "@sps/shared-utils/localized-text";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";

interface ISeoCoverProps {
  pageId?: string;
  language: string;
  locale?: string;
  previewImage?: { url: string; alt?: string };
  source?: ISeoCoverSource["kind"];
  busy?: boolean;
  onChanged: () => void;
}

export function SeoCover(props: ISeoCoverProps) {
  const ru = props.language === "ru";
  return (
    <section className="min-w-0 space-y-3">
      <h4 className="font-medium">{ru ? "Обложка ссылки" : "Link image"}</h4>
      {props.pageId ? (
        <SavedCover key={props.pageId} {...props} pageId={props.pageId} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {ru
            ? "Сначала сохраните страницу, затем выберите обложку."
            : "Save the page before choosing an image."}
        </p>
      )}
    </section>
  );
}

function SavedCover(props: ISeoCoverProps & { pageId: string }) {
  const { pageId, language, previewImage, source } = props;
  const ru = language === "ru";
  const [choosing, setChoosing] = useState(false);
  const links = pageFiles.find({
    params: {
      filters: {
        and: [
          { column: "pageId", method: "eq", value: pageId },
          { column: "variant", method: "eq", value: "cover" },
        ],
      },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
      limit: 2,
    },
  });
  const remove = pageFiles.delete();
  const covers = links.isSuccess ? links.data : undefined;
  const link = covers?.[0];
  const multiple = (covers?.length ?? 0) > 1;
  const disabled = props.busy || remove.isPending || links.isFetching;
  const src = previewImage && getFilePreviewUrl(previewImage.url);
  const t = (en: string, russian: string) => (ru ? russian : en);
  const attribution =
    source === "page"
      ? t("Page file", "Файл страницы")
      : source?.startsWith("primary")
        ? t("Site default", "Обложка сайта")
        : source
          ? t("From the Metadata template", "Из шаблона Metadata")
          : link
            ? t("File linked to this page", "Файл привязан к странице")
            : t("Template default", "По настройкам шаблона");

  function changed() {
    setChoosing(false);
    void links.refetch();
    props.onChanged();
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center gap-3">
        {src && (
          <img
            src={src}
            alt={previewImage?.alt || ""}
            className="h-16 w-24 shrink-0 rounded-md border object-contain"
          />
        )}
        <div className="min-w-0 space-y-1">
          <div className="font-medium">{attribution}</div>
          <p className="text-xs text-muted-foreground">
            {ru
              ? "Одна обложка для Open Graph и X на всех языках страницы. Меняется отдельно от текста."
              : "One image for Open Graph and X in every page language. Changes are saved separately from the text."}
          </p>
        </div>
      </div>
      {link && source && source !== "page" && !links.isFetching && (
        <p role="status">
          {ru
            ? "Публичная карточка использует запасную обложку. Проверьте доступ к файлу."
            : "The public card uses a fallback. Check file access."}
        </p>
      )}
      {links.isError || (links.isSuccess && !covers) ? (
        <div role="alert">
          {ru
            ? "Не удалось проверить обложку. "
            : "Could not load the page image. "}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-auto max-w-full gap-2 whitespace-normal"
            onClick={() => void links.refetch()}
          >
            {ru ? "Повторить" : "Retry"}
          </Button>
        </div>
      ) : multiple ? (
        <p role="alert">
          {ru
            ? "У страницы несколько обложек. Оставьте одну связь cover в разделе «Связи → Files»."
            : "Multiple covers found. Keep one cover link in Relations → Files."}
        </p>
      ) : covers && choosing ? (
        <ImageChoice
          key={link?.id ?? "new"}
          {...props}
          link={link}
          busy={disabled}
          onChanged={changed}
          onCancel={() => setChoosing(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            className="w-auto max-w-full gap-2 whitespace-normal"
            variant="outline"
            disabled={disabled || !covers}
            onClick={() => {
              remove.reset();
              setChoosing(true);
            }}
          >
            <ImagePlus className="size-4" aria-hidden />
            {link
              ? ru
                ? "Заменить обложку"
                : "Replace image"
              : ru
                ? "Выбрать обложку"
                : "Choose image"}
          </Button>
          {link && (
            <Button
              type="button"
              size="sm"
              className="w-auto max-w-full gap-2 whitespace-normal"
              variant="ghost"
              disabled={disabled}
              onClick={() =>
                remove.mutate({ id: link.id }, { onSuccess: changed })
              }
            >
              {ru ? "Вернуть обложку шаблона" : "Restore template image"}
            </Button>
          )}
        </div>
      )}
      {remove.isError && (
        <p role="alert" className="text-destructive">
          {ru
            ? "Связь с файлом сохранилась. Попробуйте снять обложку ещё раз."
            : "Could not remove the link. Try again."}
        </p>
      )}
    </div>
  );
}

interface IImageChoiceProps extends ISeoCoverProps {
  pageId: string;
  link?: IPageFile;
  onCancel: () => void;
}

function ImageChoice({
  pageId,
  language,
  locale,
  busy,
  link,
  onChanged,
  onCancel,
}: IImageChoiceProps) {
  const ru = language === "ru";
  const inputId = useId();
  const form = useForm({ defaultValues: { fileId: "" } });
  const id = useWatch({ control: form.control, name: "fileId" });
  const upload = files.create();
  const create = pageFiles.create();
  const update = pageFiles.update();
  const selected = files.findById({
    id,
    reactQueryOptions: { enabled: Boolean(id) },
  });
  const file =
    id && selected.isSuccess && selected.data?.id === id
      ? selected.data
      : undefined;
  const image =
    file?.mimeType?.startsWith("image/") &&
    file.file &&
    !file.file.startsWith("private:") &&
    file.variant !== "protected" &&
    file.variant !== privatePublicationFileVariant
      ? file
      : undefined;
  const src =
    image &&
    getFilePreviewUrl(
      image.file.startsWith("/")
        ? NEXT_PUBLIC_API_SERVICE_URL + "/public" + image.file
        : image.file,
    );
  const saving =
    busy || upload.isPending || create.isPending || update.isPending;

  function save() {
    if (!image || saving) return;
    if (link) {
      update.mutate(
        { id: link.id, data: { fileStorageModuleFileId: image.id } },
        { onSuccess: onChanged },
      );
    } else {
      create.mutate(
        {
          params: { publicRead: true },
          data: {
            pageId,
            fileStorageModuleFileId: image.id,
            variant: "cover",
            orderIndex: 0,
          },
        },
        { onSuccess: onChanged },
      );
    }
  }

  return (
    <fieldset
      className="min-w-0 space-y-3 rounded-lg border p-3"
      disabled={saving}
    >
      <legend className="px-1 text-xs font-medium">File Storage</legend>
      <FormProvider {...form}>
        <FileStorageFile
          language={language}
          isServer={false}
          variant="admin-v2-select-input"
          form={form}
          formFieldName="fileId"
          apiProps={{
            params: {
              filters: {
                and: [
                  { column: "mimeType", method: "ilike", value: "image/" },
                  { column: "variant", method: "ne", value: "protected" },
                  {
                    column: "variant",
                    method: "ne",
                    value: privatePublicationFileVariant,
                  },
                ],
              },
              orderBy: { and: [{ column: "createdAt", method: "desc" }] },
              limit: 24,
            },
          }}
        />
      </FormProvider>
      <label htmlFor={inputId} className="flex items-center gap-2 text-xs">
        <Upload className="size-4" aria-hidden />
        {ru
          ? "Или загрузите новое публичное изображение"
          : "Or upload a new public image"}
      </label>
      <Input
        id={inputId}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="min-w-0"
        onChange={(event) => {
          const chosen = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!chosen?.type.startsWith("image/")) return;
          upload.mutate(
            {
              params: { publicRead: true },
              data: {
                file: chosen,
                adminTitle: chosen.name,
                variant: "default",
              },
            },
            {
              onSuccess: (record) => form.setValue("fileId", record.id),
            },
          );
        }}
      />
      <p className="text-xs text-muted-foreground">
        {ru
          ? "Новый файл сразу попадёт в библиотеку. Обложка сменится по кнопке ниже."
          : "Uploads go straight to the library. Apply the image below to change this page."}
      </p>
      {upload.isPending && (
        <p role="status">{ru ? "Загрузка…" : "Uploading…"}</p>
      )}
      {upload.isError && (
        <p role="alert" className="text-destructive">
          {ru
            ? "Загрузка не удалась. Проверьте формат и размер файла."
            : "Upload failed. Check the file format and size."}
        </p>
      )}
      {src && image && (
        <figure className="flex items-center gap-3">
          <img
            src={src}
            alt={
              getLocalizedAlternativeText(image.alt, locale || language) ?? ""
            }
            className="h-20 w-28 rounded-md border object-contain"
          />
          <figcaption className="min-w-0 break-words text-xs">
            {image.adminTitle}
            {image.width && image.height ? (
              <span className="block text-muted-foreground">
                {image.width} × {image.height}
              </span>
            ) : null}
          </figcaption>
        </figure>
      )}
      {id && !selected.isPending && !src && (
        <p role="alert">
          {ru
            ? "Выберите доступное изображение."
            : "Choose an available image."}
        </p>
      )}
      {(create.isError || update.isError) && (
        <p role="alert" className="text-destructive">
          {ru
            ? "Не удалось привязать файл. Попробуйте ещё раз."
            : "Could not link the image. Try again."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          className="w-auto max-w-full gap-2 whitespace-normal"
          disabled={saving || !src || id === link?.fileStorageModuleFileId}
          onClick={save}
        >
          {ru ? "Сохранить обложку" : "Apply image"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-auto max-w-full gap-2 whitespace-normal"
          onClick={onCancel}
        >
          {ru ? "Отмена" : "Cancel"}
        </Button>
      </div>
    </fieldset>
  );
}

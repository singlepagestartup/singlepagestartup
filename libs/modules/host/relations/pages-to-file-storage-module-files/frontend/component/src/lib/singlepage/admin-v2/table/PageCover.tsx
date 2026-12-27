"use client";

import { useId, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { ImagePlus, Upload } from "lucide-react";
import { usePublicReadPermission } from "@sps/shared-frontend-client-api";
import { Button, Input } from "@sps/shared-ui-shadcn";
import { Component as FileStorageModuleFile } from "@sps/file-storage/models/file/frontend/component";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import {
  type IModel as IFileStorageModuleFile,
  privatePublicationFileVariant,
} from "@sps/file-storage/models/file/sdk/model";
import { api } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/client";
import type { IModel as IPageFile } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/model";
import { getFilePreviewUrl } from "@sps/shared-frontend-client-utils";
import { getLocalizedAlternativeText } from "@sps/shared-utils/localized-text";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";

interface IPageCoverProps {
  pageId: string;
  language: string;
}

function imageUrl(file?: IFileStorageModuleFile) {
  if (
    !file?.mimeType?.startsWith("image/") ||
    !file.file ||
    file.file.startsWith("private:") ||
    ("privateDigest" in file && file.privateDigest) ||
    file.variant === "protected" ||
    file.variant === privatePublicationFileVariant
  ) {
    return undefined;
  }
  return getFilePreviewUrl(
    file.file.startsWith("/")
      ? NEXT_PUBLIC_API_SERVICE_URL + "/public" + file.file
      : file.file,
  );
}

export function PageCover({ pageId, language }: IPageCoverProps) {
  const [choosing, setChoosing] = useState(false);
  const links = api.find({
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
  const remove = api.delete();
  const covers = links.data;
  const link = covers?.[0];
  const multiple = (covers?.length ?? 0) > 1;
  const unavailable = links.isError || (links.isSuccess && !covers);
  const disabled = remove.isPending || links.isFetching || unavailable;

  function changed() {
    setChoosing(false);
    void links.refetch();
  }

  return (
    <section
      aria-label="Page cover"
      className="min-w-0 space-y-3 rounded-lg border bg-background p-4 text-sm"
    >
      <h3 className="font-medium">Page cover</h3>
      <p className="text-xs text-muted-foreground">
        Open Graph and X share this cover across all page languages. Only images
        accessible to visitors appear in social previews.
      </p>
      {multiple ? (
        <p role="alert">
          Multiple covers found. Keep one cover relation in the Files table
          below.
        </p>
      ) : link ? (
        <CurrentImage
          key={link.fileStorageModuleFileId}
          fileId={link.fileStorageModuleFileId}
          language={language}
        />
      ) : covers ? (
        <p className="text-muted-foreground">No page cover selected.</p>
      ) : !unavailable ? (
        <p role="status">Loading page cover…</p>
      ) : null}
      {unavailable && (
        <div role="alert">
          Could not load the page cover.{" "}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void links.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {covers &&
        !multiple &&
        (choosing ? (
          <ImageChoice
            key={link?.id ?? "new"}
            pageId={pageId}
            language={language}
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
              variant="outline"
              disabled={disabled}
              onClick={() => {
                remove.reset();
                setChoosing(true);
              }}
            >
              <ImagePlus className="size-4" aria-hidden />
              {link ? "Replace image" : "Choose image"}
            </Button>
            {link && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() =>
                  remove.mutate({ id: link.id }, { onSuccess: changed })
                }
              >
                Remove cover
              </Button>
            )}
          </div>
        ))}
      {link && (
        <p className="text-xs text-muted-foreground">
          Removing the cover keeps the file in File Storage.
        </p>
      )}
      {remove.isError && (
        <p role="alert" className="text-destructive">
          Could not remove the cover. Try again.
        </p>
      )}
    </section>
  );
}

function CurrentImage({
  fileId,
  language,
}: {
  fileId: string;
  language: string;
}) {
  const result = fileStorageModuleFileApi.findById({ id: fileId });
  const file = result.data?.id === fileId ? result.data : undefined;
  const src = imageUrl(file);
  return (
    <div className="flex items-center gap-3">
      {src && file && (
        <img
          src={src}
          alt={getLocalizedAlternativeText(file.alt, language) ?? ""}
          className="h-16 w-24 shrink-0 rounded-md border object-contain"
        />
      )}
      <div className="min-w-0 space-y-1">
        <p className="break-words font-medium">{file?.adminTitle || fileId}</p>
        {result.isError ? (
          <p role="status" className="text-xs text-muted-foreground">
            Could not load the linked file.
          </p>
        ) : result.isPending ? (
          <p role="status" className="text-xs text-muted-foreground">
            Loading linked file…
          </p>
        ) : !src ? (
          <p role="status" className="text-xs text-muted-foreground">
            The linked file is unavailable as a public image.
          </p>
        ) : null}
      </div>
    </div>
  );
}

interface IImageChoiceProps extends IPageCoverProps {
  link?: IPageFile;
  busy?: boolean;
  onChanged: () => void;
  onCancel: () => void;
}

function ImageChoice({
  pageId,
  language,
  busy,
  link,
  onChanged,
  onCancel,
}: IImageChoiceProps) {
  const inputId = useId();
  const form = useForm({ defaultValues: { fileId: "" } });
  const id = useWatch({ control: form.control, name: "fileId" });
  const grantPublicRead = usePublicReadPermission();
  const grantReadAfterCreate = (route: string) => ({
    reactQueryOptions: {
      onSuccess: ({ id }: { id: string }) => grantPublicRead?.({ route, id }),
    },
  });
  const upload = fileStorageModuleFileApi.create(
    grantReadAfterCreate(fileStorageModuleFileApi.route),
  );
  const create = api.create(grantReadAfterCreate(api.route));
  const update = api.update();
  const selected = fileStorageModuleFileApi.findById({
    id,
    reactQueryOptions: { enabled: Boolean(id) },
  });
  const image =
    id && selected.isSuccess && selected.data?.id === id
      ? selected.data
      : undefined;
  const src = imageUrl(image);
  const saving =
    busy || upload.isPending || create.isPending || update.isPending;

  function save() {
    if (!image || !src || saving) return;
    if (link) {
      update.mutate(
        { id: link.id, data: { fileStorageModuleFileId: image.id } },
        { onSuccess: onChanged },
      );
    } else {
      create.mutate(
        {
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
        <FileStorageModuleFile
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
        Or upload a new public image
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
        Uploads go straight to the library. Apply the image below to change this
        page cover.
      </p>
      {upload.isPending && <p role="status">Uploading…</p>}
      {upload.isError && (
        <p role="alert" className="text-destructive">
          Upload failed. Check the file format and size.
        </p>
      )}
      {src && image && (
        <figure className="flex items-center gap-3">
          <img
            src={src}
            alt={getLocalizedAlternativeText(image.alt, language) ?? ""}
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
        <p role="alert">Choose an available public image.</p>
      )}
      {(create.isError || update.isError) && (
        <p role="alert" className="text-destructive">
          Could not link the image. Try again.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={saving || !src || id === link?.fileStorageModuleFileId}
          onClick={save}
        >
          Apply image
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </fieldset>
  );
}

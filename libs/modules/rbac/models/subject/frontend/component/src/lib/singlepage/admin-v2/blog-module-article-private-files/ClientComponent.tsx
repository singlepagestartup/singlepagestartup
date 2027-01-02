"use client";

import { memo, useCallback, useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button, Input, Label } from "@sps/shared-ui-shadcn";
import { Component as Role } from "@sps/rbac/models/role/frontend/component";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IArticlePrivateFiles } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-module-article-private-files";
import { labels } from "./labels";

type TPrivateFile = IArticlePrivateFiles["files"][number];

interface IPrivateFileRowProps {
  file: TPrivateFile;
  roleId: string;
  text: ReturnType<typeof labels>;
  pending: boolean;
  failed: boolean;
  grant: (fileId: string, roleId: string) => void;
  revoke: (fileId: string, roleId: string) => void;
}

const PrivateFileRow = memo(function PrivateFileRow(
  props: IPrivateFileRowProps,
) {
  const { file, text } = props;
  const selectedRole = file.roles.find((role) => role.id === props.roleId);
  const hasAccess =
    selectedRole?.methods.includes("GET") &&
    selectedRole.methods.includes("HEAD");

  return (
    <li className="space-y-3 rounded-md border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="break-all font-medium">{file.name}</h4>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!props.roleId || hasAccess || props.pending}
          onClick={() => props.grant(file.id, props.roleId)}
        >
          {text.grant}
        </Button>
      </div>
      {file.roles.length ? (
        <ul className="space-y-1">
          {file.roles.map((role) => (
            <li
              key={role.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                {role.title}
                {role.methods.length === 1 && (
                  <span className="ml-2 text-sm text-muted-foreground">
                    {text.partial}
                  </span>
                )}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={props.pending}
                aria-label={`${text.revoke} — ${role.title}`}
                onClick={() => props.revoke(file.id, role.id)}
              >
                {text.revoke}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{text.noRoles}</p>
      )}
      {props.pending && <p role="status">{text.pending}</p>}
      {props.failed && <p role="alert">{text.accessError}</p>}
    </li>
  );
});

interface IClientComponentProps {
  language: string;
  blogModuleArticleId: string;
  files: IArticlePrivateFiles["files"];
}

export function ClientComponent(props: IClientComponentProps) {
  const text = labels(props.language);
  const fileInputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const { mutateAsync: uploadFile, isPending: uploading } =
    api.blogModuleArticleFindByIdPrivateFileCreate();
  const { mutateAsync: grant } =
    api.blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate();
  const { mutateAsync: revoke } =
    api.blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete();
  const [uploadError, setUploadError] = useState<string>();
  const [accessStatus, setAccessStatus] = useState<
    Partial<Record<string, "pending" | "error" | "saved">>
  >({});
  const form = useForm({ defaultValues: { roleId: "" } });
  const roleId = useWatch({ control: form.control, name: "roleId" });

  async function upload() {
    if (!file || !roleId) return;

    setUploadError(undefined);
    const orderIndex =
      Math.max(-1, ...props.files.map((entry) => entry.orderIndex)) + 1;
    try {
      await uploadFile({
        articleId: props.blogModuleArticleId,
        file,
        data: { roleId, orderIndex },
      });
      setFile(undefined);
      if (fileInput.current) fileInput.current.value = "";
    } catch (error) {
      setUploadError(
        error instanceof Error && "status" in error && error.status === 413
          ? text.uploadTooLarge
          : text.uploadError,
      );
    }
  }

  const saveAccess = useCallback(
    async (update: typeof grant, fileId: string, roleId: string) => {
      setAccessStatus((current) => ({ ...current, [fileId]: "pending" }));
      try {
        await update({
          articleId: props.blogModuleArticleId,
          fileId,
          roleId,
        });
        setAccessStatus((current) => ({ ...current, [fileId]: "saved" }));
      } catch {
        setAccessStatus((current) => ({ ...current, [fileId]: "error" }));
      }
    },
    [props.blogModuleArticleId],
  );

  const grantAccess = useCallback(
    (fileId: string, roleId: string) => saveAccess(grant, fileId, roleId),
    [grant, saveAccess],
  );
  const revokeAccess = useCallback(
    (fileId: string, roleId: string) => saveAccess(revoke, fileId, roleId),
    [revoke, saveAccess],
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{text.publicFiles}</p>
      <p className="text-sm text-muted-foreground">{text.help}</p>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{text.role}</legend>
        <Role
          language={props.language}
          variant="admin-v2-select-input"
          isServer={false}
          renderField="title"
          formFieldName="roleId"
          form={form}
        />
        <p className="text-sm text-muted-foreground">{text.registration}</p>
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor={fileInputId}>{text.file}</Label>
          <Input
            ref={fileInput}
            id={fileInputId}
            type="file"
            disabled={uploading}
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0]);
              setUploadError(undefined);
            }}
          />
        </div>
        <Button
          type="button"
          onClick={upload}
          disabled={!file || !roleId || uploading}
        >
          {uploading ? text.uploading : text.upload}
        </Button>
      </div>
      {uploadError && <p role="alert">{uploadError}</p>}
      {props.files.length ? (
        <ul className="space-y-2">
          {props.files.map((entry) => (
            <PrivateFileRow
              key={entry.id}
              file={entry}
              roleId={roleId}
              text={text}
              pending={accessStatus[entry.id] === "pending"}
              failed={accessStatus[entry.id] === "error"}
              grant={grantAccess}
              revoke={revokeAccess}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{text.empty}</p>
      )}
    </div>
  );
}

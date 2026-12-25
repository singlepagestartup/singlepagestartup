"use client";

import { cn } from "@sps/shared-frontend-client-utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@sps/shared-ui-shadcn";
import {
  ChevronRight,
  ArrowLeftFromLine,
  ArrowRightFromLine,
  Eye,
  Monitor,
  Pencil,
  Trash2,
} from "lucide-react";
import { ReactNode, useState, useContext, useId } from "react";
import { AdminRecordPath } from "../form/relations";

import { IComponentProps, IComponentPropsExtended } from "./interface";
import { useTableContext } from "../table-controller/Context";
import { RowFields } from "./Fields";
import { DeletedRow } from "./DeletedRow";
import { FormDialog } from "../../admin/form/FormDialog";

function LinkedRecord({
  children,
  label,
  back,
}: {
  children: ReactNode;
  label: string;
  back: () => void;
}) {
  const id = useId();
  const path = useContext(AdminRecordPath);
  if (!path) return children;
  const parents = [...path.parents, { id, label: path.current, select: back }];
  return (
    <AdminRecordPath.Provider value={{ parents, current: label }}>
      <nav
        aria-label="Record path"
        className="flex min-h-[52px] flex-wrap items-center gap-1 border-b border-border py-2 pr-12 pl-4 text-xs"
      >
        {parents.map(({ id, label, select }) => (
          <span key={id ?? label} className="flex items-center gap-1">
            <Button
              type="button"
              className="h-7 w-auto px-1 text-xs text-muted-foreground"
              variant="ghost"
              onClick={select}
            >
              {label}
            </Button>
            <ChevronRight className="size-3" />
          </span>
        ))}
        {label}
      </nav>
      {children}
    </AdminRecordPath.Provider>
  );
}

export function Component<M extends { id: string }, V>(
  props: IComponentPropsExtended<M, V, IComponentProps<M, V>> & {
    onDelete?: (e: any) => unknown;
    children?: ReactNode;
  },
) {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const [isLeftModelAdminFormOpen, setIsLeftModelAdminFormOpen] =
    useState(false);
  const [isRightModelAdminFormOpen, setIsRightModelAdminFormOpen] =
    useState(false);
  const isRelation = props.type === "relation";
  const ctx = useTableContext();
  const canDelete = !props.readOnly && Boolean(props.onDelete);
  const deleteLabel = props.deleteLabel ?? "Delete";
  const recordForm = props.readOnly ? props.detailsForm : props.adminForm;
  const recordAction = props.readOnly ? "View details" : "Edit";
  const RecordIcon = props.readOnly ? Eye : Pencil;
  const hasActions =
    !props.readOnly ||
    Boolean(
      recordForm || props.leftModelAdminForm || props.rightModelAdminForm,
    );

  async function deleteRow(event: React.MouseEvent<HTMLButtonElement>) {
    if (!props.onDelete || isDeleting || ctx?.bulkDeletePending) {
      return;
    }
    setIsDeleting(true);
    setDeleteError(undefined);
    try {
      await props.onDelete(event);
    } catch (error) {
      setDeleteError(
        props.getDeleteErrorMessage?.(error) ?? "Couldn’t complete the action.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const payload = props.data as {
    id?: string;
    adminTitle?: string;
    slug?: string;
    variant?: string;
  };
  const rowId = payload.id;
  if (ctx?.deleted) {
    return (
      <div
        data-module={props.module}
        data-id={rowId}
        data-variant={props.variant}
        className={cn("@container w-full min-w-0", props.className)}
        {...(isRelation
          ? { "data-relation": props.name }
          : { "data-model": props.name })}
      >
        <DeletedRow
          data={props.data}
          language={props.language}
          readOnly={props.readOnly}
        />
      </div>
    );
  }
  if ("deletedAt" in props.data && props.data.deletedAt) return null;
  const isSelected =
    typeof rowId === "string" && ctx?.selectedRowIds.includes(rowId) === true;

  const toggleSelected = (checked: boolean | "indeterminate") => {
    if (!ctx || typeof rowId !== "string" || ctx.bulkDeletePending) {
      return;
    }

    ctx.setState((prev) => {
      const nextSelectedRowIds = new Set(prev.selectedRowIds);

      if (checked === true) {
        nextSelectedRowIds.add(rowId);
      } else {
        nextSelectedRowIds.delete(rowId);
      }

      return {
        ...prev,
        selectedRowIds: Array.from(nextSelectedRowIds),
      };
    });
  };

  return (
    <div
      data-module={props.module}
      data-id={rowId}
      data-variant={props.variant}
      className={cn("@container w-full min-w-0", props.className)}
      {...(isRelation
        ? {
            "data-relation": props.name,
          }
        : {
            "data-model": props.name,
          })}
    >
      <article className="rounded-lg border border-slate-300 bg-white p-4 shadow-sm transition hover:border-slate-400">
        <div className="flex flex-wrap items-start gap-3 @lg:flex-nowrap">
          {ctx && !props.readOnly && !props.selectionDisabled ? (
            <div className="flex h-9 shrink-0 items-start pt-1">
              <Checkbox
                checked={isSelected}
                disabled={!rowId || isDeleting || ctx.bulkDeletePending}
                aria-label={`Select row ${rowId ?? ""}`}
                onCheckedChange={toggleSelected}
              />
            </div>
          ) : null}

          <div className="min-w-0 flex-1">
            {props.children ?? (
              <RowFields
                truncate
                fields={[
                  { label: "Admin Title", value: payload.adminTitle },
                  { label: "Slug", value: payload.slug },
                  { label: "Variant", value: payload.variant },
                ].filter(({ value }) => Boolean(value))}
              />
            )}
          </div>

          {hasActions && (
            <div
              className={cn(
                "grid w-full shrink-0 grid-cols-2 gap-2 @lg:flex @lg:w-auto",
                isRelation ? "@lg:flex-col" : "@lg:items-center",
              )}
            >
              {!props.readOnly && !isRelation ? (
                <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={() => setIsPreviewOpen(true)}
                  >
                    <Monitor className="h-3 w-3" />
                    <span className="hidden lg:inline">Preview</span>
                  </Button>
                  <DialogContent className="max-h-[80vh] overflow-y-auto p-0 lg:max-w-4xl">
                    <DialogTitle className="px-6 pt-6">
                      Frontend Preview
                    </DialogTitle>
                    {props.preview ? (
                      <>
                        <DialogDescription className="sr-only">
                          Preview this record
                        </DialogDescription>
                        <div className="border-t p-6">
                          {isPreviewOpen && props.preview(props.data)}
                        </div>
                      </>
                    ) : (
                      <>
                        <DialogDescription className="px-6 pb-4">
                          Placeholder mode. Component preview stays
                          model-scoped.
                        </DialogDescription>
                        <div className="border-t p-6">
                          <div className="rounded-lg border border-dashed border-border bg-card p-5">
                            <p className="text-sm text-muted-foreground">
                              Module: {props.module}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Model: {props.name}
                            </p>
                            <p className="mt-2 font-mono text-sm">
                              ID: {payload.id}
                            </p>
                          </div>
                        </div>
                      </>
                    )}
                  </DialogContent>
                </Dialog>
              ) : null}

              {recordForm ? (
                <FormDialog
                  sheet
                  open={isEditOpen}
                  onOpenChange={setIsEditOpen}
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={cn("gap-2", isRelation ? "px-2" : undefined)}
                    aria-label={recordAction}
                    onClick={() => setIsEditOpen(true)}
                  >
                    <RecordIcon className="h-3 w-3" />
                    {!isRelation ? (
                      <span className="hidden lg:inline">{recordAction}</span>
                    ) : null}
                  </Button>
                  <SheetContent
                    side="right"
                    className="h-screen w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
                  >
                    <SheetTitle className="sr-only">{recordAction}</SheetTitle>
                    <SheetDescription className="sr-only">
                      {props.readOnly
                        ? "View saved record"
                        : "Edit entity form"}
                    </SheetDescription>
                    {isEditOpen &&
                      recordForm({
                        language: props.language,
                        data: props.data,
                        isServer: false,
                      })}
                  </SheetContent>
                </FormDialog>
              ) : null}

              {props.leftModelAdminForm ? (
                <FormDialog
                  sheet
                  open={isLeftModelAdminFormOpen}
                  onOpenChange={setIsLeftModelAdminFormOpen}
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={cn("gap-2", isRelation ? "px-2" : undefined)}
                    aria-label={
                      props.leftModelAdminFormLabel ?? "Open left model"
                    }
                    onClick={() => setIsLeftModelAdminFormOpen(true)}
                  >
                    <ArrowLeftFromLine className="h-3 w-3" />
                    {props.leftModelAdminFormLabel ? (
                      <span className="max-w-[7rem] truncate text-xs">
                        {props.leftModelAdminFormLabel}
                      </span>
                    ) : null}
                  </Button>
                  <SheetContent
                    side="right"
                    className="h-screen w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
                  >
                    <SheetTitle className="sr-only">
                      {props.leftModelAdminFormLabel ?? "Left model"}
                    </SheetTitle>
                    <SheetDescription className="sr-only">
                      Open the left model
                    </SheetDescription>
                    {isLeftModelAdminFormOpen && (
                      <LinkedRecord
                        label={props.leftModelAdminFormLabel ?? "Record"}
                        back={() => setIsLeftModelAdminFormOpen(false)}
                      >
                        {props.leftModelAdminForm({
                          language: props.language,
                          data: props.data,
                          isServer: false,
                        })}
                      </LinkedRecord>
                    )}
                  </SheetContent>
                </FormDialog>
              ) : null}

              {props.rightModelAdminForm ? (
                <FormDialog
                  sheet
                  open={isRightModelAdminFormOpen}
                  onOpenChange={setIsRightModelAdminFormOpen}
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={cn("gap-2", isRelation ? "px-2" : undefined)}
                    aria-label={
                      props.rightModelAdminFormLabel ?? "Open right model"
                    }
                    onClick={() => setIsRightModelAdminFormOpen(true)}
                  >
                    <ArrowRightFromLine className="h-3 w-3" />
                    {props.rightModelAdminFormLabel ? (
                      <span className="max-w-[7rem] truncate text-xs">
                        {props.rightModelAdminFormLabel}
                      </span>
                    ) : null}
                  </Button>
                  <SheetContent
                    side="right"
                    className="h-screen w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
                  >
                    <SheetTitle className="sr-only">
                      {props.rightModelAdminFormLabel ?? "Right model"}
                    </SheetTitle>
                    <SheetDescription className="sr-only">
                      Open the right model
                    </SheetDescription>
                    {isRightModelAdminFormOpen && (
                      <LinkedRecord
                        label={props.rightModelAdminFormLabel ?? "Record"}
                        back={() => setIsRightModelAdminFormOpen(false)}
                      >
                        {props.rightModelAdminForm({
                          language: props.language,
                          data: props.data,
                          isServer: false,
                        })}
                      </LinkedRecord>
                    )}
                  </SheetContent>
                </FormDialog>
              ) : null}

              {canDelete && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={deleteLabel}
                      disabled={isDeleting || ctx?.bulkDeletePending}
                      className={cn("gap-2", isRelation ? "px-2" : undefined)}
                    >
                      <Trash2 className="h-3 w-3" />
                      {!isRelation ? (
                        <span className="hidden lg:inline">{deleteLabel}</span>
                      ) : null}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{deleteLabel}?</AlertDialogTitle>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={(event) => {
                          void deleteRow(event);
                        }}
                      >
                        {deleteLabel}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
              {canDelete && deleteError && (
                <p role="alert" className="max-w-40 text-xs text-destructive">
                  {deleteError}
                </p>
              )}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

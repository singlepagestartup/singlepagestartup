"use client";

import { useEffect } from "react";
import { useTableContext } from "../table-controller/Context";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Checkbox,
} from "@sps/shared-ui-shadcn";
import { Trash2 } from "lucide-react";

function areSameStringArray(left: readonly string[], right: readonly string[]) {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

interface ITableRowSelectionProps {
  rowIds: readonly string[];
  onDelete: (id: string) => Promise<unknown>;
}

export function TableRowSelection({
  rowIds,
  onDelete,
}: ITableRowSelectionProps) {
  const {
    selectedRowIds = [],
    bulkDeletePending = false,
    setState,
  } = useTableContext() ?? {};

  useEffect(() => {
    if (!setState) {
      return;
    }

    setState((prev) => {
      const nextSelectedRowIds = prev.selectedRowIds.filter((id) =>
        rowIds.includes(id),
      );
      const hasVisibleChanged = !areSameStringArray(prev.visibleRowIds, rowIds);
      const hasSelectedChanged = !areSameStringArray(
        prev.selectedRowIds,
        nextSelectedRowIds,
      );

      if (!hasVisibleChanged && !hasSelectedChanged) {
        return prev;
      }

      return {
        ...prev,
        visibleRowIds: [...rowIds],
        selectedRowIds: nextSelectedRowIds,
      };
    });
  }, [rowIds, setState]);

  const visibleRowIdSet = new Set(rowIds);
  const selectedVisibleRowIds = selectedRowIds.filter((id) =>
    visibleRowIdSet.has(id),
  );
  const hasVisibleRows = rowIds.length > 0;
  const allVisibleRowsSelected =
    hasVisibleRows && selectedVisibleRowIds.length === rowIds.length;
  const hasSelectedRows = selectedVisibleRowIds.length > 0;

  const toggleVisibleRows = (checked: boolean | "indeterminate") => {
    if (!setState || bulkDeletePending) {
      return;
    }

    setState((prev) => {
      const nextSelectedRowIds = checked === true ? [...rowIds] : [];

      if (areSameStringArray(prev.selectedRowIds, nextSelectedRowIds)) {
        return prev;
      }

      return {
        ...prev,
        selectedRowIds: nextSelectedRowIds,
      };
    });
  };

  const bulkDeleteSelectedRows = async () => {
    if (!setState || !selectedVisibleRowIds.length) {
      return;
    }

    setState((prev) => ({
      ...prev,
      bulkDeletePending: true,
    }));

    try {
      await Promise.all(selectedVisibleRowIds.map((id) => onDelete(id)));
      setState((prev) => ({
        ...prev,
        selectedRowIds: [],
        bulkDeletePending: false,
      }));
    } catch {
      setState((prev) => ({
        ...prev,
        bulkDeletePending: false,
      }));
    }
  };

  return (
    <>
      {hasSelectedRows ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
          <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <Checkbox
              checked={allVisibleRowsSelected}
              disabled={bulkDeletePending || !hasVisibleRows}
              aria-label="Select visible rows"
              onCheckedChange={toggleVisibleRows}
            />
            <span>{selectedVisibleRowIds.length} selected</span>
          </label>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkDeletePending}
                className="gap-2"
              >
                <Trash2 className="h-4 w-4" />
                Delete selected
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete selected rows?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will delete {selectedVisibleRowIds.length} selected row
                  {selectedVisibleRowIds.length === 1 ? "" : "s"} from the
                  current page.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={bulkDeletePending}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  disabled={bulkDeletePending}
                  onClick={() => {
                    void bulkDeleteSelectedRows();
                  }}
                >
                  Delete selected
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : hasVisibleRows ? (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-card p-3 text-sm text-muted-foreground">
          <Checkbox
            checked={false}
            disabled={bulkDeletePending}
            aria-label="Select visible rows"
            onCheckedChange={toggleVisibleRows}
          />
          <span>Select visible rows</span>
        </div>
      ) : null}
    </>
  );
}

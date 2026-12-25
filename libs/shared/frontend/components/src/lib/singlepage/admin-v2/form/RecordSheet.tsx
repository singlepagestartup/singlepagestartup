"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import {
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@sps/shared-ui-shadcn";
import { FormDialog } from "../../admin/form/FormDialog";

interface IRecordSheetProps {
  children: ReactNode;
  title: string;
  description?: string;
}

type CloseAction =
  | { listHref: string; onClose?: never }
  | { onClose: () => void; listHref?: never };

export function RecordSheet({
  children,
  listHref,
  title,
  description = "View saved record",
  onClose,
}: IRecordSheetProps & CloseAction) {
  const router = useRouter();
  return (
    <FormDialog
      sheet
      open
      onOpenChange={(open) => {
        if (!open) {
          if (onClose) onClose();
          else router.replace(listHref, { scroll: false });
        }
      }}
    >
      <SheetContent
        side="right"
        className="h-screen w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
      >
        <SheetTitle className="sr-only">{title}</SheetTitle>
        <SheetDescription className="sr-only">{description}</SheetDescription>
        {children}
      </SheetContent>
    </FormDialog>
  );
}

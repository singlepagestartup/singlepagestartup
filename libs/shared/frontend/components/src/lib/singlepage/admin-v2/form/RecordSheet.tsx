"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@sps/shared-ui-shadcn";

export function RecordSheet({
  children,
  listHref,
  title,
}: {
  children: ReactNode;
  listHref: string;
  title: string;
}) {
  const router = useRouter();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) {
          router.replace(listHref, { scroll: false });
        }
      }}
    >
      <SheetContent
        side="right"
        className="h-screen w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
      >
        <SheetTitle className="sr-only">{title}</SheetTitle>
        <SheetDescription className="sr-only">
          View saved record
        </SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}

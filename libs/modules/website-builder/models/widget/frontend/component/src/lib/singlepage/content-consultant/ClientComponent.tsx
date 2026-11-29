"use client";

import { MessageCircle, X } from "lucide-react";
import {
  Button,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@sps/shared-ui-shadcn";
import type { IClientComponentProps } from "./interface";

export function Component(props: IClientComponentProps) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          type="button"
          aria-label={props.title}
          className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg sm:right-6 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:w-auto sm:px-5"
        >
          <MessageCircle aria-hidden="true" className="size-5" />
          <span className="hidden sm:inline">{props.title}</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="flex h-dvh w-full min-w-0 flex-col gap-0 overflow-hidden border-l-0 p-0 sm:max-w-lg sm:border-l"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-border bg-background px-4 py-4 sm:px-5">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <MessageCircle aria-hidden="true" className="size-5" />
          </div>
          <SheetTitle className="min-w-0 flex-1 text-base font-semibold">
            {props.title}
          </SheetTitle>
          <SheetDescription className="sr-only">
            {props.description}
          </SheetDescription>
          <SheetClose asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={props.closeLabel}
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
          </SheetClose>
        </header>
        {props.children}
      </SheetContent>
    </Sheet>
  );
}

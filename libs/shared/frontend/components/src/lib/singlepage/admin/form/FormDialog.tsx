"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Dialog,
  Sheet,
} from "@sps/shared-ui-shadcn";

interface IFormDialogProps {
  children: ReactNode;
  sheet?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

type CheckChanges = () => string | undefined;
export const FormChanges = createContext<Set<CheckChanges> | null>(null);

/** Closing a nested dialog checks only its own drafts. Replacing the enclosing
 * table also checks any open forms that would be unmounted with it. */
export function useFormChanges(active = true) {
  const parent = useContext(FormChanges);
  const [checks] = useState(() => new Set<CheckChanges>());
  const checkChanges = useCallback(() => {
    for (const check of checks) {
      const language = check();
      if (language) return language;
    }
    return undefined;
  }, [checks]);

  useLayoutEffect(() => {
    if (!active || !parent) return;
    parent.add(checkChanges);
    return () => {
      parent.delete(checkChanges);
    };
  }, [active, parent, checkChanges]);

  return { checks, checkChanges };
}

interface IDiscardChangesProps {
  language: string;
  onKeep: () => void;
  onDiscard: () => void;
}

export function DiscardChanges({
  language,
  onKeep,
  onDiscard,
}: IDiscardChangesProps) {
  const ru = language === "ru";
  return (
    <AlertDialog open onOpenChange={onKeep}>
      <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {ru ? "Закрыть форму без сохранения?" : "Close without saving?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {ru
              ? "Несохранённые изменения будут потеряны."
              : "Your unsaved changes will be lost."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel className="mt-0 sm:w-auto">
            {ru ? "Продолжить редактирование" : "Keep editing"}
          </AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90 sm:w-auto"
            onClick={(event) => {
              // The caller handles dismissal. Avoid a second onOpenChange
              // that would also cancel the confirmed navigation.
              event.preventDefault();
              onDiscard();
            }}
          >
            {ru ? "Закрыть без сохранения" : "Discard changes"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function FormDialog({
  children,
  sheet,
  open,
  onOpenChange,
}: IFormDialogProps) {
  const Root = sheet ? Sheet : Dialog;
  const [localOpen, setLocalOpen] = useState(false);
  const { checks, checkChanges } = useFormChanges(open ?? localOpen);
  const [language, setLanguage] = useState<string>();

  function changeOpen(next: boolean) {
    setLanguage(undefined);
    if (open === undefined) setLocalOpen(next);
    onOpenChange?.(next);
  }

  function requestOpen(next: boolean) {
    const changed = !next && checkChanges();
    if (changed) setLanguage(changed);
    else changeOpen(next);
  }

  return (
    <FormChanges.Provider value={checks}>
      <Root open={open ?? localOpen} onOpenChange={requestOpen}>
        {children}
      </Root>
      {language && (
        <DiscardChanges
          language={language}
          onKeep={() => setLanguage(undefined)}
          onDiscard={() => changeOpen(false)}
        />
      )}
    </FormChanges.Provider>
  );
}

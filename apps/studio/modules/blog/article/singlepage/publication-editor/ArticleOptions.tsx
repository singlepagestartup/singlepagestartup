"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@sps/shared-ui-shadcn/alert-dialog";

import { Input } from "@sps/shared-ui-shadcn/input";
import { Trash2 } from "lucide-react";
import { publicationText } from "./labels";
import type { TLocale } from "./interface";
export function DeleteAction({
  en,
  title,
  onDelete,
}: {
  en: boolean;
  title: string;
  onDelete: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="destructive-ghost"
          type="button"
          className="min-h-11 w-full justify-center gap-2 rounded-xl text-destructive"
          aria-label={(en ? "Delete article · " : "Удалить статью · ") + title}
        >
          <Trash2 aria-hidden className="size-4" />
          {en ? "Delete article" : "Удалить статью"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)] sm:rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {en ? "Delete this article?" : "Удалить статью?"}
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {en
              ? "The article and its private sections will disappear from the list."
              : "Статья и её закрытые разделы исчезнут из списка."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{en ? "Cancel" : "Отмена"}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-90"
            onClick={onDelete}
          >
            {en ? "Delete" : "Удалить"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
interface IArticleSettingsProps {
  language: string;
  locale: TLocale;
  slug: string;
  locked: boolean;
  onSlugChange: (slug: string) => void;
}

export function ArticleSettings({
  language,
  locale,
  slug,
  locked,
  onSlugChange,
}: IArticleSettingsProps) {
  const text = publicationText(language);
  return (
    <fieldset
      aria-label={text.settings}
      disabled={locked}
      className="min-w-0 border-t border-border pt-3"
    >
      <label className="grid min-w-0 gap-1 text-sm font-medium">
        {text.slug}
        <span className="text-xs font-normal text-muted-foreground">
          /{locale}/blog/articles/
        </span>
        <Input
          aria-label={text.slug}
          name="slug"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 bg-background font-normal"
          value={slug}
          onChange={(event) => onSlugChange(event.currentTarget.value)}
          maxLength={160}
          placeholder={text.slugPlaceholder}
        />
      </label>
    </fieldset>
  );
}

// These are editing limits. A saved value can be longer in older articles.
export function RemoveBlock({
  language,
  position,
  toggle,
}: {
  language: "ru" | "en";
  position: number;
  toggle: () => void;
}) {
  const text = publicationText(language);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="destructive-ghost"
          size="icon"
          className="size-11 shrink-0 rounded-xl"
          aria-label={text.removeBlock + " " + position}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)] sm:rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {text.removeBlockQuestion.replace("{number}", String(position))}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {text.removeBlockWarning}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-90"
            onClick={toggle}
          >
            {text.removeBlock}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

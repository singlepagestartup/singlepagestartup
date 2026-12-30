"use client";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  settingsFormStyles,
} from "@sps/shared-ui-shadcn";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { publicationText } from "./dictionary";

interface IDeleteArticleProps {
  language: string;
  title: string;
  articleId: string;
  subjectId: string;
  socialModuleProfileId: string;
  disabled?: boolean;
  onDeleted?: () => void;
}

export function DeleteArticle({
  language,
  title,
  articleId,
  subjectId,
  socialModuleProfileId,
  disabled,
  onDeleted,
}: IDeleteArticleProps) {
  const text = publicationText(language);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  async function remove() {
    if (deleting) {
      return;
    }
    setDeleting(true);
    setError(undefined);
    try {
      await subjectApi.deletePublication({
        id: subjectId,
        socialModuleProfileId,
        articleId,
        cascade: true,
      });
      setConfirming(false);
      onDeleted?.();
    } catch (cause) {
      const conflict =
        cause &&
        typeof cause === "object" &&
        "status" in cause &&
        cause.status === 409;
      setError(conflict ? text.deleteArticleConflict : text.deleteArticleError);
    } finally {
      setDeleting(false);
    }
  }
  return (
    <AlertDialog
      open={confirming}
      onOpenChange={(open) => {
        if (!deleting) {
          setConfirming(open);
          setError(undefined);
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          disabled={disabled}
          variant="ghost"
          size={onDeleted ? "default" : "icon"}
          aria-label={`${text.deleteArticle} · ${title}`}
          className={
            onDeleted
              ? "min-h-10 w-full justify-center gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
              : "size-11 rounded-xl text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          }
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {onDeleted && text.deleteArticle}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        className={
          settingsFormStyles.panel + " w-[calc(100%_-_2rem)] sm:rounded-2xl"
        }
        overlayClassName="bg-black/40"
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {text.deleteArticleQuestion.replace("{title}", () => title)}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {text.deleteArticleWarning}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel
            className="min-h-11 rounded-xl"
            disabled={deleting}
          >
            {text.cancel}
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11 rounded-xl"
            disabled={deleting}
            onClick={remove}
          >
            {deleting ? text.deletingArticle : text.deleteArticle}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

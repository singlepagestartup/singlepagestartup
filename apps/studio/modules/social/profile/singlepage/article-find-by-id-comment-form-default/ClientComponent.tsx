"use client";
import { useId, useState } from "react";
import { Component as SharedIcon } from "../../../../shared/icon";
import type { IComponentProps } from "./interface";

export function ProfileArticleFindByIdCommentFormDefault({
  placeholder,
  submitLabel,
  onPost,
  replyingTo,
}: IComponentProps) {
  const id = useId();
  const [comment, setComment] = useState("");
  const [posted, setPosted] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!comment.trim()) return;
        if (onPost) onPost(comment.trim());
        else setPosted(comment.trim());
        setComment("");
      }}
      className="min-w-0 space-y-3"
      data-ds-block="social.profile.article-find-by-id-comment-form-default"
      data-ds-layer="singlepage"
      data-module="social"
      data-model="profile"
      data-variant="article-find-by-id-comment-form-default"
    >
      <label className="block text-sm font-medium" htmlFor={id}>
        {replyingTo ? "Reply to " + replyingTo : "Your comment"}
      </label>
      <textarea
        id={id}
        rows={replyingTo ? 2 : 3}
        placeholder={placeholder}
        value={comment}
        onChange={(event) => {
          setComment(event.target.value);
        }}
        className="block w-full min-w-0 resize-y rounded-xl border border-border bg-card px-4 py-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted-foreground"
      />
      <div className="flex flex-wrap items-center justify-end gap-3">
        {posted && !onPost && (
          <p
            role="status"
            className="mr-auto min-w-0 whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]"
          >
            <span className="block font-medium text-foreground">
              Your local comment
            </span>
            {posted}
          </p>
        )}
        <button
          type="submit"
          disabled={!comment.trim()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition enabled:hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted-foreground disabled:cursor-not-allowed disabled:opacity-40"
        >
          {submitLabel}
          <SharedIcon variant="phosphor" name="paper-plane-tilt" />
        </button>
      </div>
    </form>
  );
}

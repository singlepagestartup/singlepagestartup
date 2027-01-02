"use client";
import { memo, useState } from "react";
import { Component as SharedIcon } from "../../../../shared/icon";
import { Component as Profile } from "../../../profile";
import type {
  ArticleComment,
  ProfileArticleFindByIdCommentFindDefaultProps,
} from "./interface";

function createComment(text: string): ArticleComment {
  return {
    id: crypto.randomUUID(),
    text,
    author: "You",
    avatar: "",
    date: "Just now",
    likes: 0,
  };
}

const action =
  "inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted-foreground";
const CommentItem = memo(function CommentItem({
  comment,
  depth = 0,
}: {
  comment: ArticleComment;
  depth?: number;
}) {
  const [liked, setLiked] = useState(false);
  const [replying, setReplying] = useState(false);
  const [replies, setReplies] = useState<ArticleComment[]>([]);
  const thread = [...(comment.replies ?? []), ...replies];
  const initials = comment.author
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <li
      className={
        depth === 0
          ? "border-t border-border pt-5"
          : depth === 1
            ? "ml-3 border-l-2 border-border pl-3 sm:ml-5 sm:pl-5"
            : "border-t border-border pt-4"
      }
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {comment.avatar ? (
          <img
            src={comment.avatar}
            alt=""
            className="size-8 rounded-full border border-border object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid size-8 place-items-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
          >
            {initials}
          </span>
        )}
        <span className="text-sm font-semibold">{comment.author}</span>
        <span className="text-xs text-muted-foreground">{comment.date}</span>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-base leading-7 [overflow-wrap:anywhere]">
        {comment.text}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-5">
        <button
          type="button"
          className={
            action + " aria-pressed:font-semibold aria-pressed:text-foreground"
          }
          aria-label={"Like comment by " + comment.author}
          aria-pressed={liked}
          onClick={() => setLiked((value) => !value)}
        >
          <SharedIcon variant="phosphor" name="thumbs-up" />
          {comment.likes + Number(liked)}
        </button>
        <button
          type="button"
          className={action}
          aria-expanded={replying}
          onClick={() => setReplying((value) => !value)}
        >
          {replying ? "Cancel reply" : "Reply"}
        </button>
      </div>
      {replying && (
        <Profile
          variant="article-find-by-id-comment-form-default"
          replyingTo={comment.author}
          placeholder="Write a reply…"
          submitLabel="Post reply"
          onPost={(text) => {
            const reply = createComment(text);
            setReplies((current) => [...current, reply]);
            setReplying(false);
          }}
        />
      )}
      {thread.length > 0 && (
        <ol className="mt-3 space-y-3">
          {thread.map((reply) => (
            <CommentItem key={reply.id} depth={depth + 1} comment={reply} />
          ))}
        </ol>
      )}
    </li>
  );
});

export function Component({
  comments,
}: ProfileArticleFindByIdCommentFindDefaultProps) {
  const [added, setAdded] = useState<ArticleComment[]>([]);
  return (
    <section
      aria-label="Article comments"
      className="min-w-0 space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-8"
      data-ds-block="social.widget.profile-article-find-by-id-comment-find-default"
      data-ds-layer="singlepage"
      data-module="social"
      data-model="widget"
      data-variant="profile-article-find-by-id-comment-find-default"
    >
      <h2 className="text-2xl font-semibold">Comments</h2>
      <Profile
        variant="article-find-by-id-comment-form-default"
        onPost={(text) => {
          const next = createComment(text);
          setAdded((current) => [next, ...current]);
        }}
      />
      <ol className="space-y-5">
        {[...added, ...comments].map((comment) => (
          <CommentItem key={comment.id} comment={comment} />
        ))}
      </ol>
    </section>
  );
}

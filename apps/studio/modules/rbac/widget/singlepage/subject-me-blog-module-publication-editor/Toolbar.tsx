"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Tabs, TabsList, TabsTrigger } from "@sps/shared-ui-shadcn/tabs";
import { Eye } from "lucide-react";
import { useId, type ReactNode } from "react";
import { publicationText } from "./labels";
import type { IPublication } from "./interface";

const accessChoices = ["public", "private", "paid"] as const;
interface IToolbarProps {
  language: "ru" | "en";
  settings: ReactNode;
  deleteAction?: ReactNode;
  seoSettings: ReactNode;
  saved: boolean;
  published: boolean;
  hasArticle: boolean;
  access: IPublication["access"];
  hasPrivateAttachments: boolean;
  publicAccessBlocked: boolean;
  productChoice: ReactNode;
  preview: "reader" | "guest" | null;
  onStatusChange: (published: boolean) => void;
  onAccessChange: (access: IPublication["access"]) => void;
  onPreviewChange: (preview: "reader" | "guest" | null) => void;
  onSave: () => void;
}

export function Toolbar({
  language,
  settings,
  deleteAction,
  seoSettings,
  saved,
  published,
  hasArticle,
  access,
  hasPrivateAttachments,
  publicAccessBlocked,
  productChoice,
  preview,
  onStatusChange,
  onAccessChange,
  onPreviewChange,
  onSave,
}: IToolbarProps) {
  const statusGroup = useId();
  const text = publicationText(language);
  const accessGroup = useId();
  const blockedHelp = hasPrivateAttachments
    ? text.existingProtected
    : text.pendingProtected;
  return (
    <aside
      aria-label={text.articleControls}
      className="grid min-w-0 gap-4 lg:sticky lg:top-0 lg:col-start-2 lg:row-span-full lg:-mt-8 lg:max-h-dvh lg:w-[19.2rem] lg:overflow-y-auto lg:py-8"
    >
      <div className="min-w-0 rounded-3xl border border-border bg-card">
        <div className="grid min-w-0 gap-3 p-4 lg:px-5">
          <div className="grid min-w-0 gap-2">
            <h3 className="text-sm font-semibold">{text.publicationStatus}</h3>
            <div
              role="radiogroup"
              aria-label={text.publicationStatus}
              className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
            >
              {(["hidden", "published"] as const).map((value) => (
                <label
                  key={value}
                  className="relative flex min-h-9 cursor-pointer items-center justify-center rounded-md px-1 text-sm font-medium text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring has-disabled:cursor-not-allowed"
                >
                  <input
                    type="radio"
                    name={statusGroup}
                    value={value}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                    checked={published === (value === "published")}
                    onChange={() => onStatusChange(value === "published")}
                  />
                  {value === "hidden" ? text.draft : text.published}
                </label>
              ))}
            </div>
          </div>
          <div className="grid min-w-0 gap-3 border-t border-border pt-3">
            <h3 id={accessGroup} className="text-sm font-semibold">
              {text.access}
            </h3>
            <div
              role="radiogroup"
              aria-labelledby={accessGroup}
              className="grid min-w-0 gap-1"
            >
              {accessChoices.map((choice) => {
                const id = `${accessGroup}-${choice}`;
                const blocked = choice === "public" && publicAccessBlocked;
                return (
                  <label
                    key={choice}
                    className="flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg py-1 text-sm has-disabled:cursor-not-allowed"
                  >
                    <input
                      type="radio"
                      name={accessGroup}
                      data-article-access
                      checked={access === choice}
                      onChange={() => onAccessChange(choice)}
                      className="mt-0.5 size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-primary bg-card p-0.5 checked:bg-primary checked:bg-clip-content focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
                      value={choice}
                      disabled={blocked}
                      aria-labelledby={id}
                      aria-describedby={id + "-help"}
                    />
                    <span className="grid min-w-0 gap-0.5">
                      <span
                        id={id}
                        className={
                          blocked
                            ? "font-medium text-muted-foreground"
                            : "font-medium"
                        }
                      >
                        {text[choice]}
                      </span>
                      <span
                        id={id + "-help"}
                        className="text-xs leading-4 text-muted-foreground"
                      >
                        {blocked ? blockedHelp : text[`${choice}Help`]}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            {access === "paid" && productChoice}
          </div>
          {settings}
        </div>
        <div className="grid gap-2 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-1 lg:px-5">
          {preview && access !== "public" && (
            <Tabs
              value={preview}
              onValueChange={(value) =>
                onPreviewChange(value === "guest" ? "guest" : "reader")
              }
              className="min-w-0 sm:col-span-2 lg:col-span-1"
            >
              <TabsList
                aria-label={text.previewAudience}
                className="grid grid-cols-2"
              >
                <TabsTrigger value="reader">{text.withAccess}</TabsTrigger>
                <TabsTrigger value="guest">{text.guest}</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <Button
            type="button"
            variant="outline"
            className="min-h-10 gap-2"
            aria-pressed={Boolean(preview)}
            onClick={() => onPreviewChange(preview ? null : "reader")}
          >
            <Eye aria-hidden="true" className="size-4" />
            {preview ? text.returnToEditor : text.previewArticle}
          </Button>
          <Button type="button" className="min-h-10" onClick={onSave}>
            {!published
              ? text.saveDraft
              : hasArticle
                ? text.save
                : text.publish}
          </Button>
          {saved && (
            <p
              role="status"
              className="text-center text-sm text-muted-foreground sm:col-span-2 lg:col-span-1"
            >
              {text.saved}
            </p>
          )}
        </div>
        {deleteAction && (
          <div className="border-t border-border p-4 lg:px-5">
            {deleteAction}
          </div>
        )}
      </div>
      {seoSettings}
    </aside>
  );
}

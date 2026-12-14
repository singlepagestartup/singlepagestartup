"use client";

import { Button, Input, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { TipTapEditor } from "@sps/shared-ui-shadcn/tiptap";
import type { IPublicationWidgetInput } from "@sps/rbac/models/subject/sdk/model";
import { Plus } from "lucide-react";
import { publicationText } from "../dictionary";

export type TPublicationLocale = "en" | "ru";
type TLocalizedText = Partial<Record<TPublicationLocale, string>>;

export interface IArticleFields {
  title: TLocalizedText;
  subtitle: TLocalizedText;
  description: TLocalizedText;
}

interface IContentFieldsProps {
  content: IArticleFields;
  language: string;
  locale: TPublicationLocale;
  locked: boolean;
  bodyLabel: string;
  onChange: (field: keyof IArticleFields, value: string) => void;
}

export function ContentFields({
  content,
  language,
  locale,
  locked,
  bodyLabel,
  onChange,
}: IContentFieldsProps) {
  const text = publicationText(language);
  return (
    <>
      <label className={settingsFormStyles.label}>
        {text.title}
        <Input
          className={settingsFormStyles.field}
          lang={locale}
          value={content.title[locale] ?? ""}
          maxLength={160}
          onChange={(event) => onChange("title", event.currentTarget.value)}
        />
      </label>
      <div className={settingsFormStyles.label}>
        {text.summary}
        <TipTapEditor
          allowCopyButton={false}
          key={locale}
          value={content.subtitle[locale] ?? ""}
          className="min-h-20"
          label={text.summary}
          language={language}
          disabled={locked}
          onValueChange={(value, empty) =>
            onChange("subtitle", empty ? "" : value)
          }
        />
      </div>
      <div className={settingsFormStyles.label}>
        {bodyLabel}
        <TipTapEditor
          allowCopyButton={false}
          key={locale}
          value={content.description[locale] ?? ""}
          label={bodyLabel}
          language={language}
          disabled={locked}
          onValueChange={(value, empty) =>
            onChange("description", empty ? "" : value)
          }
        />
      </div>
    </>
  );
}

interface IProtectedFieldsProps {
  language: string;
  locale: TPublicationLocale;
  locked: boolean;
  widgets: IPublicationWidgetInput[];
  onChange: (
    orderIndex: number,
    field: "title" | "description",
    value: string,
  ) => void;
  onAdd: () => void;
}

export function ProtectedFields({
  language,
  locale,
  locked,
  widgets,
  onChange,
  onAdd,
}: IProtectedFieldsProps) {
  const text = publicationText(language);
  return (
    <>
      {widgets.map((widget, index) => (
        <fieldset
          key={widget.orderIndex}
          className="grid gap-3 rounded-xl border border-border p-3 sm:p-4"
        >
          <legend className="px-1 text-sm font-medium">
            {text.continuation}
            {widgets.length > 1 ? " " + (index + 1) : ""}
          </legend>
          <label className={settingsFormStyles.label}>
            {text.blockTitle}
            <Input
              className={settingsFormStyles.field}
              lang={locale}
              value={widget.title[locale] ?? ""}
              onChange={(event) =>
                onChange(widget.orderIndex, "title", event.currentTarget.value)
              }
              maxLength={160}
            />
          </label>
          <div className={settingsFormStyles.label}>
            {text.continuation}
            <TipTapEditor
              allowCopyButton={false}
              key={locale}
              value={widget.description[locale] ?? ""}
              label={
                text.continuation +
                (widgets.length > 1 ? " " + (index + 1) : "")
              }
              language={language}
              disabled={locked}
              onValueChange={(value, empty) =>
                onChange(widget.orderIndex, "description", empty ? "" : value)
              }
            />
          </div>
        </fieldset>
      ))}
      <Button
        type="button"
        variant="outline"
        className={settingsFormStyles.secondary + " justify-self-start"}
        onClick={onAdd}
      >
        <Plus aria-hidden="true" className="size-4" />
        {text.addBlock}
      </Button>
    </>
  );
}

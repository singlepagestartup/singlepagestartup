"use client";

import { Button, Input, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { TipTapEditor } from "@sps/shared-ui-shadcn/tiptap";
import type { IPublicationWidgetInput } from "@sps/rbac/models/subject/sdk/model";
import { Plus, Trash2, Undo2 } from "lucide-react";
import { memo, useCallback, useId } from "react";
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

export interface ISectionDraft extends IPublicationWidgetInput {
  removed?: true;
}

interface IProtectedFieldsProps {
  language: string;
  locale: TPublicationLocale;
  locked: boolean;
  widgets: ISectionDraft[];
  onChange: (
    sectionId: string | number,
    field: "title" | "description",
    value: string,
  ) => void;
  onAdd: () => void;
  onToggleRemoval: (sectionId: string | number) => void;
}

interface ISectionFieldsProps extends Omit<
  IProtectedFieldsProps,
  "widgets" | "onAdd"
> {
  widget: ISectionDraft;
  position: number;
  multiple: boolean;
}

const SectionFields = memo(function SectionFields({
  widget,
  position,
  multiple,
  language,
  locale,
  locked,
  onChange,
  onToggleRemoval,
}: ISectionFieldsProps) {
  const text = publicationText(language);
  const titleId = useId();
  const label = multiple
    ? text.continuation + " " + position
    : text.continuation;
  const sectionId = widget.placementId ?? widget.orderIndex;
  const toggle = useCallback(
    () => onToggleRemoval(sectionId),
    [onToggleRemoval, sectionId],
  );
  if (widget.removed) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-2 text-sm text-muted-foreground">
        <span role="status">
          {text.removedBlock.replace("{number}", String(position))}
        </span>
        <Button
          type="button"
          variant="ghost"
          disabled={locked}
          onClick={toggle}
          aria-label={text.restoreBlock + " " + position}
        >
          <Undo2 aria-hidden="true" className="size-4" />
          {text.restoreBlock}
        </Button>
      </div>
    );
  }
  return (
    <fieldset
      aria-labelledby={titleId}
      className="grid min-w-0 gap-3 rounded-xl border border-border p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={titleId} className="text-sm font-semibold">
          {label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground hover:text-destructive"
          onClick={toggle}
          disabled={locked}
          aria-label={text.removeBlock + " " + position}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          {text.removeBlock}
        </Button>
      </div>
      <label className={settingsFormStyles.label}>
        {text.blockTitle}
        <Input
          className={settingsFormStyles.field}
          lang={locale}
          value={widget.title[locale] ?? ""}
          onChange={(event) =>
            onChange(sectionId, "title", event.currentTarget.value)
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
          label={label}
          language={language}
          disabled={locked}
          onValueChange={(value, empty) =>
            onChange(sectionId, "description", empty ? "" : value)
          }
        />
      </div>
    </fieldset>
  );
});

export function ProtectedFields({
  language,
  locale,
  locked,
  widgets,
  onChange,
  onAdd,
  onToggleRemoval,
}: IProtectedFieldsProps) {
  const text = publicationText(language);
  return (
    <>
      {widgets.map((widget, index) => (
        <SectionFields
          key={widget.placementId ?? widget.orderIndex}
          widget={widget}
          position={index + 1}
          multiple={widgets.length > 1}
          language={language}
          locale={locale}
          locked={locked}
          onChange={onChange}
          onToggleRemoval={onToggleRemoval}
        />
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

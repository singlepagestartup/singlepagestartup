"use client";

import type {
  IPublicationFile,
  IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@sps/shared-ui-shadcn";
import { TipTapEditor } from "@sps/shared-ui-shadcn/tiptap";
import type { IPublicationMaterial } from "@sps/website-builder/models/widget/sdk/model";
import {
  ChevronDown,
  Image,
  LayoutGrid,
  PanelsTopLeft,
  Plus,
  RectangleHorizontal,
  Shapes,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { memo, useCallback, useId, useState } from "react";
import { publicationText } from "../dictionary";
import { variant } from "./interface";
import type { ISelectedFile } from "./Attachments";
import { MaterialEditor } from "./MaterialEditor";

export type TPublicationLocale = "en" | "ru";
export type TSectionKind = "text" | IPublicationMaterial["kind"];
type TLocalizedText = Partial<Record<TPublicationLocale, string>>;

const kinds = [
  { id: "text", Icon: Type, label: "blockText" },
  { id: "slider", Icon: PanelsTopLeft, label: "blockSlider" },
  { id: "features", Icon: LayoutGrid, label: "blockFeatures" },
  { id: "buttons", Icon: RectangleHorizontal, label: "blockButtons" },
  { id: "media", Icon: Image, label: "blockMedia" },
  { id: "logotype", Icon: Shapes, label: "blockLogotype" },
] as const;

const titleField =
  "block w-full min-w-0 border-0 bg-transparent p-0 text-foreground outline-none placeholder:text-muted-foreground/75 focus-visible:decoration-primary";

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
  introduction: boolean;
  photoRevision: number;
  onInsertPhoto: (file: File) => string | undefined;
  onPhotoError: (message: string) => void;
  resolvePhotoSrc: (src: string) => string | undefined;
  onChange: (field: keyof IArticleFields, value: string) => void;
}

export function ContentFields({
  content,
  language,
  locale,
  locked,
  introduction,
  photoRevision,
  onInsertPhoto,
  onPhotoError,
  resolvePhotoSrc,
  onChange,
}: IContentFieldsProps) {
  const text = publicationText(language);
  return (
    <>
      <textarea
        aria-label={text.title}
        placeholder={text.title}
        className={
          titleField +
          " resize-none text-4xl font-semibold leading-tight tracking-tight [field-sizing:content] sm:text-5xl"
        }
        rows={1}
        lang={locale}
        value={content.title[locale] ?? ""}
        maxLength={160}
        disabled={locked}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        onChange={(event) =>
          onChange("title", event.currentTarget.value.replace(/[\r\n]/g, " "))
        }
      />
      <TipTapEditor
        appearance="inline"
        allowCopyButton={false}
        key={locale + "-summary"}
        value={content.subtitle[locale] ?? ""}
        className="text-xl leading-8 text-muted-foreground"
        contentClassName="min-h-8 text-xl leading-8 text-muted-foreground [&>p]:my-0"
        label={text.summary}
        placeholder={text.summary}
        language={language}
        disabled={locked}
        onValueChange={(value, empty) =>
          onChange("subtitle", empty ? "" : value)
        }
      />
      {introduction && (
        <p className="text-sm leading-5 text-muted-foreground">
          {text.publicPhotoHint}
        </p>
      )}
      <TipTapEditor
        appearance="inline"
        allowCopyButton={false}
        blockMenu
        onInsertPhoto={onInsertPhoto}
        onPhotoError={onPhotoError}
        resolvePhotoSrc={resolvePhotoSrc}
        key={locale + "-body-" + photoRevision}
        value={content.description[locale] ?? ""}
        label={introduction ? text.publicIntroduction : text.publicBody}
        placeholder={text.bodyPrompt}
        language={language}
        disabled={locked}
        onValueChange={(value, empty) =>
          onChange("description", empty ? "" : value)
        }
      />
    </>
  );
}

export interface ISectionDraft extends IPublicationWidgetInput {
  removed?: true;
}

type TSectionId = string | number;

interface IProtectedFieldsProps {
  language: string;
  locale: TPublicationLocale;
  locked: boolean;
  widgets: ISectionDraft[];
  saved: IPublicationFile[];
  selected: ISelectedFile[];
  onSelectFiles: (files: ISelectedFile[]) => void;
  onChange: (
    sectionId: TSectionId,
    field: "title" | "description",
    value: string,
  ) => void;
  onMaterialChange: (
    sectionId: TSectionId,
    value: IPublicationMaterial,
  ) => void;
  onAdd: (kind: TSectionKind) => void;
  onKindChange: (sectionId: TSectionId, kind: TSectionKind) => void;
  onToggleRemoval: (sectionId: TSectionId) => void;
}

interface IBlockChoiceProps {
  language: string;
  kind?: TSectionKind;
  disabled: boolean;
  onSelect: (kind: TSectionKind) => void;
}

function BlockChoice({
  language,
  kind,
  disabled,
  onSelect,
}: IBlockChoiceProps) {
  const text = publicationText(language);
  const [open, setOpen] = useState(false);
  const selected = kinds.find(({ id }) => id === kind);
  const Icon = selected?.Icon ?? Plus;
  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={selected ? "ghost" : "outline"}
          disabled={disabled}
          aria-label={selected ? text.changeBlock : text.addBlock}
          className={
            selected
              ? "w-auto gap-2 px-2 text-muted-foreground"
              : "w-auto gap-2 rounded-full"
          }
        >
          <Icon aria-hidden="true" className="size-4" />
          {selected ? text[selected.label] : text.addBlock}
          {selected && <ChevronDown aria-hidden="true" className="size-3" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="grid w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5"
        aria-label={text.blockType}
      >
        {kinds.map(({ id, Icon, label }) => (
          <Button
            key={id}
            type="button"
            variant="ghost"
            className="min-h-10 w-full justify-start gap-3 px-3 text-left"
            aria-pressed={kind ? kind === id : undefined}
            onClick={() => {
              onSelect(id);
              setOpen(false);
            }}
          >
            <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
            {text[label]}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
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
  saved,
  selected,
  onSelectFiles,
  onChange,
  onMaterialChange,
  onKindChange,
  onToggleRemoval,
}: ISectionFieldsProps) {
  const text = publicationText(language);
  const titleId = useId();
  const [replacement, setReplacement] = useState<TSectionKind | null>(null);
  const [extraText, setExtraText] = useState(false);
  const label = multiple
    ? text.continuation + " " + position
    : text.continuation;
  const sectionId = widget.placementId ?? widget.orderIndex;
  const kind = widget.material?.kind ?? "text";
  const toggle = useCallback(
    () => onToggleRemoval(sectionId),
    [onToggleRemoval, sectionId],
  );
  const changeMaterial = useCallback(
    (value: IPublicationMaterial) => onMaterialChange(sectionId, value),
    [onMaterialChange, sectionId],
  );

  function select(nextKind: TSectionKind) {
    if (nextKind === kind) return;
    if (widget.material) setReplacement(nextKind);
    else onKindChange(sectionId, nextKind);
  }

  if (widget.removed) {
    return (
      <div className="flex flex-wrap items-center gap-3 border-b border-dashed border-border pb-3 text-sm text-muted-foreground">
        <span role="status">
          {text.removedBlock.replace("{number}", String(position))}
        </span>
        <Button
          type="button"
          variant="ghost"
          className="w-auto gap-2"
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
      data-module="blog"
      data-relation={
        widget.placementId
          ? "articles-to-website-builder-module-widgets"
          : undefined
      }
      data-id={widget.placementId}
      data-variant={variant}
      aria-labelledby={titleId}
      className="grid min-w-0 gap-4"
    >
      <legend id={titleId} className="sr-only">
        {label}
      </legend>
      <div className="flex items-center justify-between gap-2">
        <BlockChoice
          language={language}
          kind={kind}
          disabled={locked}
          onSelect={select}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-destructive"
          disabled={locked}
          aria-label={text.removeBlock + " " + position}
          onClick={toggle}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
      </div>
      {replacement && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 px-3 py-2 text-sm"
          role="group"
          aria-label={text.replaceBlockTitle}
        >
          <span className="grow">{text.replaceBlockQuestion}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={locked}
            className="w-auto"
            onClick={() => setReplacement(null)}
          >
            {text.cancel}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={locked}
            className="w-auto"
            onClick={() => {
              onKindChange(sectionId, replacement);
              setReplacement(null);
            }}
          >
            {text.replaceBlockTitle}
          </Button>
        </div>
      )}
      <input
        aria-label={text.blockTitle}
        placeholder={text.blockTitle}
        className={titleField + " text-2xl font-semibold leading-tight"}
        disabled={locked}
        lang={locale}
        value={widget.title[locale] ?? ""}
        onChange={(event) =>
          onChange(sectionId, "title", event.currentTarget.value)
        }
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        maxLength={160}
      />
      {!widget.material || widget.description[locale] || extraText ? (
        <TipTapEditor
          appearance="inline"
          allowCopyButton={false}
          blockMenu
          blockActions={kinds
            .filter(({ id }) => id !== "text" && id !== kind)
            .map(({ id, label, Icon }) => ({
              id,
              Icon,
              label: text[label],
              onSelect: () => select(id),
            }))}
          key={locale}
          value={widget.description[locale] ?? ""}
          label={label}
          placeholder={text.protectedPrompt}
          language={language}
          disabled={locked}
          onValueChange={(value, empty) =>
            onChange(sectionId, "description", empty ? "" : value)
          }
        />
      ) : (
        <Button
          type="button"
          variant="ghost"
          className="w-auto justify-self-start gap-2 px-2 text-muted-foreground"
          disabled={locked}
          onClick={() => setExtraText(true)}
        >
          <Plus aria-hidden="true" className="size-4" />
          {text.addBlockText}
        </Button>
      )}
      {widget.material && (
        <MaterialEditor
          key={widget.material.kind}
          language={language}
          locale={locale}
          locked={locked}
          material={widget.material}
          saved={saved}
          selected={selected}
          onChange={changeMaterial}
          onSelect={onSelectFiles}
        />
      )}
    </fieldset>
  );
});

export function ProtectedFields({
  language,
  locale,
  locked,
  widgets,
  onAdd,
  saved,
  selected,
  onSelectFiles,
  onChange,
  onMaterialChange,
  onKindChange,
  onToggleRemoval,
}: IProtectedFieldsProps) {
  return (
    <div className="grid gap-8">
      {widgets.map((widget, index) => (
        <SectionFields
          key={widget.placementId ?? widget.orderIndex}
          widget={widget}
          position={index + 1}
          multiple={widgets.length > 1}
          language={language}
          locale={locale}
          locked={locked}
          saved={saved}
          selected={selected}
          onSelectFiles={onSelectFiles}
          onChange={onChange}
          onMaterialChange={onMaterialChange}
          onKindChange={onKindChange}
          onToggleRemoval={onToggleRemoval}
        />
      ))}
      <div className="justify-self-start">
        <BlockChoice language={language} disabled={locked} onSelect={onAdd} />
      </div>
    </div>
  );
}

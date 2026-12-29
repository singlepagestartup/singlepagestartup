"use client";

import {
  publicationDivider,
  type IPublicationFile,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ToggleGroup,
  ToggleGroupItem,
  buttonVariants,
  settingsFormStyles,
} from "@sps/shared-ui-shadcn";
import { articleTitleStyle } from "@sps/ui-adapter/tiptap";
import { TipTapEditor } from "@sps/shared-ui-shadcn/tiptap";
import {
  isPublicationGallery,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Film,
  Image,
  Minus,
  LockKeyhole,
  LockKeyholeOpen,
  LoaderCircle,
  PanelsTopLeft,
  Plus,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { memo, useCallback, useId, useRef, useState } from "react";
import { publicationText } from "../dictionary";
import { variant } from "./interface";
import type { ISelectedFile } from "./DraftFile";
import {
  MaterialEditor,
  blockAccept,
  fileSelectionError,
  type TFileBlock,
} from "./MaterialEditor";

export type TPublicationLocale = "en" | "ru";
export type TSectionKind = "text" | "divider" | "slider" | TFileBlock;
type TLocalizedText = Partial<Record<TPublicationLocale, string>>;

const kinds = [
  { id: "text", Icon: Type, label: "blockText" },
  { id: "photo", Icon: Image, label: "blockPhoto" },
  { id: "video", Icon: Film, label: "blockVideo" },
  { id: "slider", Icon: PanelsTopLeft, label: "blockGallery" },
  { id: "file", Icon: FileText, label: "blockFile" },
  { id: "divider", Icon: Minus, label: "blockDivider" },
] as const;

const titleField =
  "block w-full min-w-0 border-0 bg-transparent p-0 text-foreground outline-none placeholder:text-muted-foreground/75 focus-visible:decoration-primary";

export interface IArticleFields {
  title: TLocalizedText;
  subtitle: TLocalizedText;
  description: TLocalizedText;
}

interface ILanguageSwitchProps {
  language: string;
  label: string;
  locale: TPublicationLocale;
  disabled: boolean;
  onChange: (locale: TPublicationLocale) => void;
}

export function LanguageSwitch({
  language,
  label,
  locale,
  disabled,
  onChange,
}: ILanguageSwitchProps) {
  const text = publicationText(language);
  return (
    <ToggleGroup
      type="single"
      size="sm"
      aria-label={label}
      className="w-fit gap-0.5 rounded-lg bg-muted p-0.5"
      value={locale}
      disabled={disabled}
      onValueChange={(value) => {
        if (value === "ru" || value === "en") onChange(value);
      }}
    >
      {(["ru", "en"] as const).map((value) => {
        const name = value === "ru" ? text.russian : text.english;
        return (
          <ToggleGroupItem
            key={value}
            value={value}
            aria-label={name}
            title={name}
            className="h-8 min-w-10 px-2 text-xs font-medium text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
          >
            {value.toUpperCase()}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

interface IContentFieldsProps {
  content: IArticleFields;
  language: string;
  locale: TPublicationLocale;
  locked: boolean;
  onChange: (field: keyof IArticleFields, value: string) => void;
}

export function ContentFields({
  content,
  language,
  locale,
  locked,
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
          " resize-none [field-sizing:content] " +
          articleTitleStyle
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
        autoFocus={false}
        key={locale + "-summary"}
        value={content.subtitle[locale] ?? ""}
        className="text-lg leading-8 text-muted-foreground"
        contentClassName="text-lg leading-8 text-muted-foreground"
        label={text.summary}
        placeholder={text.summary}
        language={language}
        disabled={locked}
        onValueChange={(value, empty) =>
          onChange("subtitle", empty ? "" : value)
        }
      />
    </>
  );
}

export interface ISectionDraft extends IPublicationWidgetInput {
  placementId?: string;
  draftId: string;
  fileKind?: TFileBlock;
  focusOnMount?: boolean;
  protected?: boolean;
  downloadName?: string;
  caption?: TLocalizedText;
  sliderId?: string;

  removed?: true;
}

type TSectionId = string;

interface IBlockFieldsProps {
  language: string;
  defaultLocale: TPublicationLocale;
  blockLocales: Partial<Record<string, TPublicationLocale>>;
  onLocaleChange: (sectionId: string, locale: TPublicationLocale) => void;
  locked: boolean;
  widgets: ISectionDraft[];
  onToggleAccess: (sectionId: string) => void;
  changingId?: string;
  paid: boolean;
  saved: IPublicationFile[];
  selected: ISelectedFile[];
  onSelectFiles: (files: ISelectedFile[]) => void;
  onChange: (
    sectionId: TSectionId,
    locale: TPublicationLocale,
    field: "title" | "description" | "caption",
    value: string,
  ) => void;
  onMaterialChange: (
    sectionId: TSectionId,
    value: IPublicationMaterial,
  ) => void;
  onAdd: (
    kind: TSectionKind,
    after?: TSectionId,
    files?: ISelectedFile[],
  ) => void;
  onMove: (sectionId: TSectionId, direction: -1 | 1) => void;
  onToggleRemoval: (sectionId: TSectionId) => void;
}

interface IBlockChoiceProps {
  language: string;
  label?: string;
  disabled: boolean;
  onSelect: (kind: TSectionKind) => void;
}

function BlockChoice({
  language,
  label,
  disabled,
  onSelect,
}: IBlockChoiceProps) {
  const text = publicationText(language);
  const [open, setOpen] = useState(false);
  const actionLabel = label ?? text.addBlock;
  const insertingText = useRef(false);
  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={actionLabel}
          title={actionLabel}
          onKeyDown={(event) => {
            if (event.key === "/") {
              event.preventDefault();
              setOpen(true);
            }
          }}
          className="size-8 rounded-full p-0 text-muted-foreground"
        >
          <Plus aria-hidden="true" className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="grid w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5"
        aria-label={text.blockType}
        onCloseAutoFocus={(event) => {
          if (insertingText.current) event.preventDefault();
          insertingText.current = false;
        }}
      >
        {kinds.map(({ id, Icon, label }) => (
          <Button
            key={id}
            type="button"
            variant="ghost"
            className="min-h-10 w-full justify-start gap-3 px-3 text-left"
            onClick={() => {
              insertingText.current = id === "text";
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
  IBlockFieldsProps,
  "widgets" | "defaultLocale" | "blockLocales"
> {
  locale: TPublicationLocale;
  widget: ISectionDraft;
  position: number;

  canMoveUp: boolean;
  canMoveDown: boolean;
}

const SectionFields = memo(function SectionFields({
  widget,
  position,

  canMoveUp,
  canMoveDown,
  language,
  locale,
  locked,
  saved,
  selected,
  onSelectFiles,
  onChange,
  onMaterialChange,
  onAdd,
  onToggleRemoval,
  onToggleAccess,
  changingId,
  paid,
  onLocaleChange,
  onMove,
}: ISectionFieldsProps) {
  const text = publicationText(language);
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);
  const [showTitle] = useState(() => Object.values(widget.title).some(Boolean));
  const [showDescription] = useState(() =>
    Object.values(widget.description).some(Boolean),
  );
  const values = Object.values(widget.description).filter(Boolean);
  const divider =
    !widget.material &&
    !showTitle &&
    values.length > 0 &&
    values.every((value) => value === publicationDivider);
  const translatable =
    !divider &&
    (!widget.material ||
      showTitle ||
      showDescription ||
      widget.fileKind === "photo" ||
      (widget.material.kind !== "media" &&
        !isPublicationGallery(widget.material)));
  const translation =
    widget.fileKind === "photo" ? widget.caption : widget.description;
  const block = kinds.find(
    ({ id }) =>
      id === (divider ? "divider" : (widget.fileKind ?? widget.material?.kind)),
  );
  const label =
    position === 1 && !widget.protected
      ? text.publicBody
      : text.blockText + " " + position;
  const accessLabel =
    (widget.protected ? text.openBlock : text.lockBlock) + " " + position;
  const canChange =
    !showTitle &&
    (!widget.material ||
      (!showDescription &&
        (widget.material.kind === "media" ||
          isPublicationGallery(widget.material))));
  const sectionId = widget.draftId;
  const toggle = useCallback(
    () => onToggleRemoval(sectionId),
    [onToggleRemoval, sectionId],
  );
  const changeMaterial = useCallback(
    (value: IPublicationMaterial) => onMaterialChange(sectionId, value),
    [onMaterialChange, sectionId],
  );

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
      className="group relative -my-1 grid min-h-9 min-w-0 items-center gap-2 border-y border-transparent py-2 pe-10 hover:border-foreground/30 focus-within:border-foreground/30 sm:pe-0"
    >
      <legend id={titleId} className="sr-only">
        {block ? text[block.label] + " " + position : label}
      </legend>
      <div
        className={
          "absolute end-0 top-0 bottom-0 z-10 flex w-9 flex-col items-center sm:-end-12 " +
          (widget.protected
            ? "text-foreground before:absolute before:inset-y-0 before:start-0 before:w-0.5 before:rounded-full before:bg-primary"
            : "text-muted-foreground")
        }
      >
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={accessLabel}
          aria-pressed={Boolean(widget.protected)}
          disabled={locked || Boolean(changingId) || !canChange}
          onClick={() => onToggleAccess(sectionId)}
          title={
            widget.protected
              ? paid
                ? text.paidBlock
                : text.privateBlock
              : text.lockBlock
          }
          className="sticky top-3 size-8 shrink-0 rounded-full bg-background"
        >
          {changingId === sectionId ? (
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
          ) : widget.protected ? (
            <LockKeyhole aria-hidden className="size-4" />
          ) : (
            <LockKeyholeOpen aria-hidden className="size-4" />
          )}
        </Button>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {translatable && (
          <>
            <LanguageSwitch
              language={language}
              label={text.blockLanguage.replace("{number}", String(position))}
              locale={locale}
              onChange={(value) => onLocaleChange(sectionId, value)}
              disabled={locked}
            />
            {!translation?.[locale] &&
              translation?.[locale === "ru" ? "en" : "ru"] && (
                <span className="text-xs text-muted-foreground">
                  {text.translationMissing}
                </span>
              )}
          </>
        )}
        <div className="ms-auto flex shrink-0 items-center gap-1 text-muted-foreground lg:opacity-0 lg:transition-opacity lg:focus-within:opacity-100 lg:group-hover:opacity-100 lg:[&_button]:size-8 [@media(hover:none)]:opacity-100">
          {(canMoveUp || canMoveDown) && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={locked || !canMoveUp}
                aria-label={text.moveBlockUp + " " + position}
                onClick={() => onMove(sectionId, -1)}
              >
                <ArrowUp aria-hidden="true" className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={locked || !canMoveDown}
                aria-label={text.moveBlockDown + " " + position}
                onClick={() => onMove(sectionId, 1)}
              >
                <ArrowDown aria-hidden="true" className="size-4" />
              </Button>
            </>
          )}
          <AlertDialog open={confirming} onOpenChange={setConfirming}>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={locked}
                aria-label={text.removeBlock + " " + position}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className={settingsFormStyles.panel}>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {text.removeBlockQuestion.replace(
                    "{number}",
                    String(position),
                  )}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {text.removeBlockWarning}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  className={buttonVariants({ variant: "destructive" })}
                  disabled={locked}
                  onClick={toggle}
                >
                  {text.removeBlock}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {showTitle && (
        <input
          aria-label={text.blockTitle}
          placeholder={text.blockTitle}
          className={titleField + " text-2xl font-semibold leading-tight"}
          disabled={locked}
          lang={locale}
          value={widget.title[locale] ?? ""}
          onChange={(event) =>
            onChange(sectionId, locale, "title", event.currentTarget.value)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          maxLength={160}
        />
      )}
      {divider ? (
        <hr className="my-4 border-border" />
      ) : (
        (!widget.material || showDescription) && (
          <TipTapEditor
            appearance="inline"
            allowCopyButton={false}
            autoFocus={widget.focusOnMount ?? false}
            blockMenu
            blockActions={kinds.map(({ id, Icon, label }) => ({
              id,
              Icon,
              label: text[label],
              onSelect: () => onAdd(id, sectionId),
            }))}
            key={locale}
            value={widget.description[locale] ?? ""}
            label={label}
            placeholder={text.bodyPrompt}
            language={language}
            disabled={locked}
            onValueChange={(value, empty) => {
              onChange(sectionId, locale, "description", empty ? "" : value);
            }}
          />
        )
      )}
      {widget.material && (
        <MaterialEditor
          key={widget.material.kind}
          language={language}
          locale={locale}
          locked={locked}
          material={widget.material}
          onRemove={() => setConfirming(true)}
          downloadName={widget.downloadName}
          fileKind={widget.fileKind}
          saved={saved}
          selected={selected}
          onChange={changeMaterial}
          onSelect={onSelectFiles}
        />
      )}
      {widget.material && widget.fileKind === "photo" && (
        <input
          aria-label={text.photoDescription}
          placeholder={text.photoDescription}
          lang={locale}
          value={widget.caption?.[locale] ?? ""}
          maxLength={300}
          disabled={locked}
          onChange={(event) =>
            onChange(sectionId, locale, "caption", event.currentTarget.value)
          }
          className="min-w-0 border-0 bg-transparent text-sm text-muted-foreground outline-none focus-visible:underline"
        />
      )}
    </fieldset>
  );
});

export function BlockFields({
  language,
  defaultLocale,
  blockLocales,
  locked,
  widgets,
  onAdd,
  onMove,
  saved,
  selected,
  onSelectFiles,
  onChange,
  onMaterialChange,
  onToggleRemoval,
  onToggleAccess,
  changingId,
  paid,
  onLocaleChange,
}: IBlockFieldsProps) {
  const text = publicationText(language);
  const active = widgets.filter((widget) => !widget.removed);
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef<{ kind: TFileBlock | "slider"; after?: string } | null>(
    null,
  );
  const [error, setError] = useState<string>();
  const choose = useCallback(
    (kind: TSectionKind, after?: string) => {
      setError(undefined);
      if (locked) return;
      if (kind === "text" || kind === "divider") {
        onAdd(kind, after);
        return;
      }
      const input = picker.current;
      if (!input) return;
      target.current = { kind, after };
      input.multiple = kind === "slider";
      input.accept = blockAccept[kind === "slider" ? "photo" : kind];
      input.click();
    },
    [locked, onAdd],
  );
  return (
    <div className="grid min-w-0 gap-4">
      <input
        type="file"
        hidden
        ref={picker}
        aria-label={text.selectFile}
        disabled={locked}
        onChange={(event) => {
          const choice = target.current;
          target.current = null;
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!choice || !files.length || locked) return;
          const { kind, after } = choice;
          const error = fileSelectionError(
            files,
            kind === "slider" ? "photo" : kind,
            language,
          );
          setError(error);
          if (error) return;
          onAdd(
            kind,
            after,
            files.map((file) => ({
              id: crypto.randomUUID(),
              file,
              purpose: kind === "file" ? "download" : "material",
            })),
          );
        }}
      />
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
      {widgets.map((widget, index) => (
        <div key={widget.draftId} className="grid min-w-0 gap-3">
          <SectionFields
            widget={widget}
            position={index + 1}
            paid={paid}
            changingId={changingId}
            onToggleAccess={onToggleAccess}
            onLocaleChange={onLocaleChange}
            canMoveUp={widget !== active[0]}
            canMoveDown={widget !== active.at(-1)}
            language={language}
            locale={blockLocales[widget.draftId] ?? defaultLocale}
            locked={locked}
            saved={saved}
            selected={selected}
            onSelectFiles={onSelectFiles}
            onChange={onChange}
            onMaterialChange={onMaterialChange}
            onAdd={choose}
            onToggleRemoval={onToggleRemoval}
            onMove={onMove}
          />
          {!widget.removed && widget !== active.at(-1) && (
            <div className="justify-self-center">
              <BlockChoice
                language={language}
                label={text.addBlockAfter.replace(
                  "{number}",
                  String(index + 1),
                )}
                disabled={locked}
                onSelect={(kind) => choose(kind, widget.draftId)}
              />
            </div>
          )}
        </div>
      ))}
      <div className="justify-self-center">
        <BlockChoice language={language} disabled={locked} onSelect={choose} />
      </div>
    </div>
  );
}

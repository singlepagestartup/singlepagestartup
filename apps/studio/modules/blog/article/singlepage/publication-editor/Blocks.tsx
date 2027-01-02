"use client";
import { useRef, useState } from "react";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@sps/shared-ui-shadcn/popover";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  Image,
  LockKeyhole,
  LockKeyholeOpen,
  Minus,
  PanelsTopLeft,
  Plus,
  Type,
  Undo2,
} from "lucide-react";
import { LanguageSwitch } from "../../../../shared/SeoFields";
import { RemoveBlock } from "./ArticleOptions";
import { variant, type ISection, type TLocale } from "./interface";
import { publicationText } from "./labels";
import { RichField } from "./RichField";
import { hasSection } from "./validation";

const kinds = [
  { id: "text", Icon: Type, label: "blockText" },
  { id: "photo", Icon: Image, label: "blockPhoto" },
  { id: "video", Icon: Film, label: "blockVideo" },
  { id: "slider", Icon: PanelsTopLeft, label: "blockGallery" },
  { id: "file", Icon: FileText, label: "blockFile" },
  { id: "divider", Icon: Minus, label: "blockDivider" },
] as const;

type TKind = ISection["kind"];
type TFileKind = Exclude<TKind, "text" | "divider">;
const photos = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const accepted = {
  photo: photos,
  slider: photos,
  video: ["video/mp4", "video/webm"],
  file: [] as string[],
};

interface IBlocksProps {
  language: TLocale;
  sections: ISection[];
  paid: boolean;
  onChange: (sections: ISection[]) => void;
  onAccess: (id: string) => void;
  onFile: (file: File) => string;
  resolveFile: (id: string) => string | undefined;
}

function AddBlock({
  language,
  after,
  onAdd,
}: {
  language: TLocale;
  after?: number;
  onAdd: (kind: TKind) => void;
}) {
  const text = publicationText(language);
  const [open, setOpen] = useState(false);
  const label = after
    ? text.addBlockAfter.replace("{number}", String(after))
    : text.addBlock;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={label}
          title={label}
          data-add-block
          onKeyDown={(event) => {
            if (event.key === "/") {
              event.preventDefault();
              setOpen(true);
            }
          }}
          className="size-8 justify-self-center rounded-full p-0 text-muted-foreground"
        >
          <Plus aria-hidden className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={text.blockType}
        className="grid w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5"
      >
        {kinds.map(({ id, Icon, label }) => (
          <Button
            key={id}
            type="button"
            variant="ghost"
            className="min-h-10 w-full justify-start gap-3 px-3 text-left"
            onClick={() => {
              onAdd(id);
              setOpen(false);
            }}
          >
            <Icon aria-hidden className="size-4 text-muted-foreground" />
            {text[label]}
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

interface ISectionContent {
  language: TLocale;
  locale: TLocale;
  section: ISection;
  position: number;
  resolveFile: IBlocksProps["resolveFile"];
  onFile?: IBlocksProps["onFile"];
  onChange?: (patch: Partial<ISection>) => void;
  onAdd?: (kind: TKind) => void;
}

export function SectionContent({
  language,
  locale,
  section,
  position,
  resolveFile,
  onChange,
  onFile,
  onAdd,
}: ISectionContent) {
  const [slide, setSlide] = useState(0);
  const text = publicationText(language);
  const caption = section.caption?.[locale] ?? "";
  const media = section.media ?? [];
  const item = media[slide];
  if (section.kind === "divider") return <hr className="my-4 border-border" />;
  if (section.kind === "text") {
    return (
      <RichField
        key={locale}
        language={language}
        label={
          position === 1 && !section.protected
            ? text.publicBody
            : text.blockText + " " + position
        }
        value={section.body?.[locale] ?? ""}
        resolvePhotoSrc={resolveFile}
        onInsertPhoto={onFile}
        onChange={
          onChange
            ? (body) => onChange({ body: { ...section.body, [locale]: body } })
            : undefined
        }
        blockActions={
          onAdd
            ? kinds
                .filter(
                  ({ id }) =>
                    id === "video" || id === "file" || id === "slider",
                )
                .map(({ id, label, Icon }) => ({
                  label: text[label],
                  Icon,
                  run: () => onAdd(id),
                }))
            : []
        }
      />
    );
  }
  if (!item) return null;
  const src = resolveFile(item.id);
  if (section.kind === "file")
    return (
      <a
        href={src}
        download={item.name}
        className="flex min-w-0 items-center gap-3 rounded-xl bg-muted p-4 text-sm font-medium hover:underline"
      >
        <FileText
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground"
        />
        <span className="truncate">{item.name}</span>
      </a>
    );
  if (section.kind === "video")
    return (
      <video
        controls
        playsInline
        src={src}
        aria-label={item.name}
        className="max-h-[60vh] w-full rounded-xl"
      />
    );
  return (
    <figure className="grid min-w-0 gap-2">
      <img
        alt={caption || item.name}
        src={src}
        className="max-h-[60vh] w-full rounded-xl object-contain"
      />
      {media.length > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={
              language === "en" ? "Previous photo" : "Предыдущее фото"
            }
            onClick={() => setSlide((slide + media.length - 1) % media.length)}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <span>
            {slide + 1} / {media.length}
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={language === "en" ? "Next photo" : "Следующее фото"}
            onClick={() => setSlide((slide + 1) % media.length)}
          >
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
      {section.kind === "photo" &&
        (onChange ? (
          <input
            aria-label={text.photoDescription}
            placeholder={text.photoDescription}
            value={caption}
            maxLength={300}
            lang={locale}
            onChange={(event) =>
              onChange({
                caption: {
                  ...section.caption,
                  [locale]: event.currentTarget.value,
                },
              })
            }
            className="min-w-0 border-0 bg-transparent text-sm text-muted-foreground outline-none focus-visible:underline"
          />
        ) : (
          caption && (
            <figcaption className="text-sm text-muted-foreground">
              {caption}
            </figcaption>
          )
        ))}
    </figure>
  );
}

export function Blocks({
  language,
  sections,
  paid,
  onChange,
  onAccess,
  onFile,
  resolveFile,
}: IBlocksProps) {
  const text = publicationText(language);
  const [locales, setLocales] = useState<Record<string, TLocale>>({});
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef<{ kind: TFileKind; after?: string }>(null);
  const [error, setError] = useState("");
  const active = sections.filter((section) => !section.removed);

  function patch(id: string, changes: Partial<ISection>) {
    onChange(
      sections.map((section) =>
        section.id === id ? { ...section, ...changes } : section,
      ),
    );
  }
  function move(section: ISection, step: number) {
    const target = active[active.indexOf(section) + step];
    if (!target) return;
    const updated = sections.map((item) =>
      item === target ? section : item === section ? target : item,
    );
    onChange(updated);
  }
  function add(kind: TKind, after?: string, files?: File[]) {
    setError("");
    if (kind !== "text" && kind !== "divider" && !files) {
      if (!picker.current) return;
      target.current = { kind, after };
      picker.current.accept = accepted[kind].join(",");
      picker.current.multiple = kind === "slider";
      picker.current.click();
      return;
    }
    const index = after
      ? sections.findIndex((section) => section.id === after)
      : sections.length - 1;
    const anchor = sections[index];
    const replace =
      anchor && !anchor.removed && !hasSection(anchor) && kind !== "text";
    const updated = sections.slice();
    updated.splice(replace ? index : index + 1, replace ? 1 : 0, {
      kind,
      id: crypto.randomUUID(),
      protected: Boolean(anchor?.protected),
      media: files?.map((file) => ({ id: onFile(file), name: file.name })),
    });
    onChange(updated);
  }

  return (
    <div className="grid min-w-0 gap-4">
      <input
        type="file"
        ref={picker}
        hidden
        aria-label={text.selectFile}
        onChange={(event) => {
          const choice = target.current;
          target.current = null;
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!choice || !files.length) return;
          const { kind, after } = choice;
          if (
            kind !== "file" &&
            files.some((file) => !accepted[kind].includes(file.type))
          ) {
            setError(kind === "video" ? text.chooseVideo : text.choosePhoto);
            return;
          }
          add(kind, after, files);
        }}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {sections.map((section, index) => {
        const position = index + 1;
        const locale = locales[section.id] ?? language;
        const scope = section.protected;
        const bilingual = section.kind === "text" || section.kind === "photo";
        const translation =
          section.kind === "photo" ? section.caption : section.body;
        const label = kinds.find((item) => item.id === section.kind)!.label;
        const other = locale === "en" ? "ru" : "en";
        return section.removed ? (
          <div
            key={section.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-border pb-3 text-sm text-muted-foreground"
          >
            <span role="status">
              {text.removedBlock.replace("{number}", String(position))}
            </span>
            <Button
              type="button"
              variant="ghost"
              className="w-auto gap-2"
              onClick={() => patch(section.id, { removed: false })}
            >
              <Undo2 aria-hidden className="size-4" />
              {text.restoreBlock}
            </Button>
          </div>
        ) : (
          <div key={section.id} className="grid min-w-0 gap-3">
            <fieldset
              data-article-body
              data-module="blog"
              data-relation={
                section.placementId
                  ? "articles-to-website-builder-module-widgets"
                  : undefined
              }
              data-id={section.placementId}
              data-variant={variant}
              aria-label={text[label] + " " + position}
              className="group relative -my-1 grid min-h-9 min-w-0 items-center gap-2 border-y border-transparent py-2 pe-10 hover:border-foreground/30 focus-within:border-foreground/30 sm:pe-0"
            >
              <div
                className={
                  "absolute end-0 top-0 bottom-0 z-10 flex w-9 flex-col items-center sm:-end-12 " +
                  (scope
                    ? "text-foreground before:absolute before:inset-y-0 before:start-0 before:w-0.5 before:rounded-full before:bg-primary"
                    : "text-muted-foreground")
                }
              >
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-pressed={Boolean(scope)}
                  aria-label={
                    (scope ? text.openBlock : text.lockBlock) + " " + position
                  }
                  title={
                    scope
                      ? paid
                        ? text.paidBlock
                        : text.privateBlock
                      : text.lockBlock
                  }
                  onClick={() => onAccess(section.id)}
                  className="sticky top-3 size-8 shrink-0 rounded-full bg-background"
                >
                  {scope ? (
                    <LockKeyhole className="size-4" aria-hidden />
                  ) : (
                    <LockKeyholeOpen className="size-4" aria-hidden />
                  )}
                </Button>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {bilingual && (
                  <>
                    <LanguageSwitch
                      language={language}
                      label={text.blockLanguage.replace(
                        "{number}",
                        String(position),
                      )}
                      locale={locale}
                      onChange={(value) =>
                        setLocales((previous) => ({
                          ...previous,
                          [section.id]: value,
                        }))
                      }
                      disabled={false}
                    />
                    {!translation?.[locale] && translation?.[other] && (
                      <span className="text-xs text-muted-foreground">
                        {text.translationMissing}
                      </span>
                    )}
                  </>
                )}
                <div className="ms-auto flex shrink-0 items-center gap-1 text-muted-foreground lg:opacity-0 lg:transition-opacity lg:focus-within:opacity-100 lg:group-hover:opacity-100 lg:[&_button]:size-8 [@media(hover:none)]:opacity-100">
                  {active.length > 1 && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={text.moveBlockUp + " " + position}
                        disabled={section === active[0]}
                        onClick={() => move(section, -1)}
                      >
                        <ArrowUp aria-hidden className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={text.moveBlockDown + " " + position}
                        disabled={section === active.at(-1)}
                        onClick={() => move(section, 1)}
                      >
                        <ArrowDown aria-hidden className="size-4" />
                      </Button>
                    </>
                  )}
                  <RemoveBlock
                    language={language}
                    position={position}
                    toggle={() => patch(section.id, { removed: true })}
                  />
                </div>
              </div>
              <SectionContent
                language={language}
                locale={locale}
                section={section}
                position={position}
                onFile={onFile}
                onChange={(changes) => patch(section.id, changes)}
                onAdd={(kind) => add(kind, section.id)}
                resolveFile={resolveFile}
              />
            </fieldset>
            {section !== active.at(-1) && (
              <AddBlock
                language={language}
                after={position}
                onAdd={(kind) => add(kind, section.id)}
              />
            )}
          </div>
        );
      })}
      <AddBlock language={language} onAdd={(kind) => add(kind)} />
    </div>
  );
}

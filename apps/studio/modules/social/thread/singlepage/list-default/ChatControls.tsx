import { Component as SharedIcon } from "../../../../shared/icon";

import {
  forwardRef,
  type SVGProps,
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { twMerge as twMerge } from "tailwind-merge";
import type IconGlyphs from "../../../../shared/icon/singlepage/phosphor/icons.json";
import type { SocialPreviewProfile } from "./Component";
import type { SocialPreviewAttachment } from "../../../widget/singlepage/chat-overview-default/utils";
interface IModuleIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}
type IconName = keyof typeof IconGlyphs;
function createIcon(name: IconName) {
  const Component = forwardRef<SVGSVGElement, IModuleIconProps>(
    function ModuleGlyph({ className, size = 20, children, ...props }, ref) {
      return (
        <span className="contents">
          <Icon
            name={name}
            className={twMerge("h-5 w-5", className)}
            svgProps={{ ...props, ref, width: size, height: size }}
          />
        </span>
      );
    },
  );
  Component.displayName = `Phosphor(${name})`;
  return Component;
}
function Icon(props: {
  name: keyof typeof IconGlyphs;
  size?: 20 | 24;
  className?: string;
  svgProps?: React.SVGProps<SVGSVGElement>;
}) {
  return <SharedIcon {...props} variant="phosphor" />;
}

interface IChatImagePickerProps {
  language?: "en" | "ru";
  file?: File | null;
  image?: SocialPreviewAttachment;
  onChange: (file: File | null) => void;
}
/** Presentation-only media picker; the chat model has no persisted image field. */
export function ChatImagePicker({
  language,
  file,
  image,
  onChange,
}: IChatImagePickerProps) {
  const ru = language === "ru";
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const url = preview || image?.url;
  return (
    <fieldset className="min-w-0 rounded-2xl bg-muted p-4">
      <legend className={kit.label}>
        {ru ? "Изображение чата" : "Chat image"}
      </legend>
      <div className="flex min-w-0 flex-wrap items-center gap-4">
        <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-border bg-card">
          {url ? (
            <img
              src={url}
              alt="Chat image preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <Image className="h-6 w-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={kit.secondary}
              aria-label={
                ru
                  ? url
                    ? "Изменить изображение"
                    : "Выбрать изображение"
                  : url
                    ? "Change chat image"
                    : "Choose chat image"
              }
              onClick={() => input.current?.click()}
            >
              {ru
                ? url
                  ? "Изменить"
                  : "Выбрать изображение"
                : url
                  ? "Change image"
                  : "Choose image"}
            </button>
            {url && (
              <button
                type="button"
                className={kit.plain}
                aria-label={ru ? "Удалить изображение" : "Remove chat image"}
                onClick={() => {
                  onChange(null);
                  setError("");
                  if (input.current) input.current.value = "";
                }}
              >
                {ru ? "Удалить" : "Remove"}
              </button>
            )}
          </div>
          {(file?.name || image?.name) && (
            <p className={`mt-2 break-all text-xs ${kit.muted}`}>
              {file?.name ?? image?.name}
            </p>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        tabIndex={-1}
        className="sr-only"
        aria-label="Chat image file"
        onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = "";
          if (!selected) return;
          if (!selected.type.startsWith("image/")) {
            setError(ru ? "Выберите изображение." : "Choose an image file.");
            return;
          }
          setError("");
          onChange(selected);
        }}
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
interface IChatParticipantPickerProps {
  language?: "en" | "ru";
  profiles: SocialPreviewProfile[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  minimum?: number;
  scope?: "participant" | "member";
}
export function ChatParticipantPicker({
  language,
  profiles,
  selectedIds,
  onChange,
  minimum = 0,
  scope = "participant",
}: IChatParticipantPickerProps) {
  const ru = language === "ru";
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const resultsId = useId();
  const addProfile = useCallback(
    (id: string) => {
      onChange([...selectedIds, id]);
      setQuery("");
      input.current?.focus();
    },
    [onChange, selectedIds],
  );
  const removeProfile = useCallback(
    (id: string) => {
      onChange(selectedIds.filter((selected) => selected !== id));
      input.current?.focus();
    },
    [onChange, selectedIds],
  );
  const normalized = query.trim().toLowerCase();
  const results = normalized
    ? profiles.filter(
        (profile) =>
          !selectedIds.includes(profile.id) &&
          `${profile.name} ${profile.context ?? ""}`
            .toLowerCase()
            .includes(normalized),
      )
    : [];
  const selected = profiles.filter((profile) =>
    selectedIds.includes(profile.id),
  );
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className={`${kit.label} mb-3`}>
        {ru
          ? "Участники"
          : scope === "member"
            ? "Chat members"
            : "Participants"}
      </legend>
      <ul
        aria-label={
          scope === "member" ? "Selected members" : "Selected participants"
        }
        className="flex min-w-0 flex-wrap gap-2"
      >
        {selected.map((profile) => (
          <ParticipantChip
            key={profile.id}
            profile={profile}
            scope={scope}
            disabled={selectedIds.length <= minimum}
            onRemove={removeProfile}
          />
        ))}
      </ul>
      {!selected.length && (
        <p className={`text-sm ${kit.muted}`}>
          {ru
            ? "Выберите участников."
            : scope === "member"
              ? "No members selected."
              : "No participants selected."}
        </p>
      )}
      <label className="grid gap-2">
        <span className={kit.label}>
          {ru
            ? "Поиск участников"
            : scope === "member"
              ? "Search profiles"
              : "Search participants"}
        </span>
        <span className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={input}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              ru ? "Имя или описание профиля" : "Name or profile details..."
            }
            aria-controls={resultsId}
            className={`${kit.field} pl-11`}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                const first = document
                  .getElementById(resultsId)
                  ?.querySelector<HTMLButtonElement>("button");
                if (first) {
                  event.preventDefault();
                  first.focus();
                }
              }
            }}
          />
        </span>
      </label>
      <ul
        id={resultsId}
        aria-label="Profile search results"
        className="grid min-w-0 gap-2"
      >
        {results.map((profile) => (
          <SearchResultRow
            key={profile.id}
            profile={profile}
            scope={scope}
            onAdd={addProfile}
          />
        ))}
      </ul>
      <p role="status" className={`text-xs ${kit.muted}`}>
        {ru
          ? !normalized
            ? ""
            : results.length
              ? "Найдено: " + results.length
              : "Профили не найдены."
          : !normalized
            ? "Search to add a profile. Selected profiles stay visible above."
            : results.length
              ? `${results.length} matching profile${results.length === 1 ? "" : "s"}.`
              : "No available matching profiles."}
      </p>
    </fieldset>
  );
}
interface IParticipantChipProps {
  profile: SocialPreviewProfile;
  scope: "participant" | "member";
  disabled: boolean;
  onRemove: (id: string) => void;
}
interface ISearchResultRowProps {
  profile: SocialPreviewProfile;
  scope: "participant" | "member";
  onAdd: (id: string) => void;
}
const X = createIcon("x");
const Search = createIcon("magnifying-glass");
const Plus = createIcon("plus");
const Image = createIcon("image");
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";
const buttonBase =
  "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold transition motion-reduce:transition-none enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";
const kit = {
  secondary: `${buttonBase} border border-border bg-card text-foreground enabled:hover:bg-muted ${focus}`,
  plain: `${buttonBase} text-muted-foreground enabled:hover:text-foreground ${focus}`,
  field:
    "min-h-12 w-full min-w-0 rounded-xl border border-border bg-card px-4 py-2 text-base text-foreground outline-none transition motion-reduce:transition-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-card)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-60 [&[readonly]]:bg-muted aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
  muted: "text-muted-foreground",
  label: "text-sm font-semibold text-foreground",
  focus: focus,
};
const ParticipantChip = memo(function ParticipantChip({
  profile,
  scope,
  disabled,
  onRemove,
}: IParticipantChipProps) {
  return (
    <li className="flex min-w-0 max-w-full items-center gap-1 rounded-xl border border-border bg-muted pl-3">
      <span className="min-w-0 break-words text-sm">{profile.name}</span>
      <button
        type="button"
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${kit.focus} disabled:opacity-40`}
        aria-label={`Remove ${scope} ${profile.name}`}
        disabled={disabled}
        onClick={() => onRemove(profile.id)}
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
});
const SearchResultRow = memo(function SearchResultRow({
  profile,
  scope,
  onAdd,
}: ISearchResultRowProps) {
  return (
    <li className="flex min-h-14 min-w-0 items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2">
      <span className="min-w-0">
        <span className="block break-words text-sm font-semibold">
          {profile.name}
        </span>
        {profile.context && (
          <span className={`mt-1 block text-xs ${kit.muted}`}>
            {profile.context}
          </span>
        )}
      </span>
      <button
        type="button"
        aria-label={`Add ${scope} ${profile.name}`}
        className={`${kit.secondary} shrink-0 gap-2 px-3`}
        onClick={() => onAdd(profile.id)}
      >
        <Plus className="h-5 w-5" />
        Add
      </button>
    </li>
  );
});

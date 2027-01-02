import { useState, type ReactNode, type InputHTMLAttributes } from "react";
import { Plus, Trash2, ArrowUp } from "lucide-react";
import { settingsFormStyles as s } from "@sps/shared-ui-shadcn/form/styles";
export { Choice, Relations, type Options } from "./select";
export { s };
export const pair = "grid min-w-0 gap-4 sm:grid-cols-2";
export const split =
  "grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.42fr)_minmax(20rem,1fr)]";
export const stack = "grid min-w-0 content-start gap-5";
export const field = "grid min-w-0 content-start gap-2 text-sm font-medium";
export const uid = () => crypto.randomUUID();
export const slugify = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
export function Panel({
  title,
  children,
  action,
}: {
  title: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section
      className={s.panel + " grid content-start gap-5 [overflow-wrap:anywhere]"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Text({
  label,
  value,
  onChange,
  area,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: string;
  value: string;
  onChange: (v: string) => void;
  area?: boolean;
}) {
  return (
    <label className={field}>
      {label}
      {area ? (
        <textarea
          className={s.textarea}
          value={value}
          placeholder={props.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className={s.field}
          {...props}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-foreground"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
export { FormActions as Actions } from "./form-actions";
export function Add({ label, click }: { label: string; click: () => void }) {
  return (
    <button type="button" className={s.plain} onClick={click}>
      <Plus aria-hidden />
      {label}
    </button>
  );
}
export function Remove({ en, click }: { en: boolean; click: () => void }) {
  return (
    <button
      type="button"
      className={s.secondary + " px-3"}
      onClick={click}
      aria-label={en ? "Remove" : "Убрать"}
    >
      <Trash2 aria-hidden />
    </button>
  );
}
export function Locales({
  locale,
  set,
}: {
  locale: string;
  set: (v: string) => void;
}) {
  return (
    <div className="flex w-fit rounded-lg bg-muted p-1">
      {["ru", "en"].map((code) => (
        <button
          type="button"
          className="min-h-8 rounded-md px-3 text-xs font-medium uppercase text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
          key={code}
          aria-pressed={locale === code}
          onClick={() => set(code)}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
export function Photos({
  en,
  value,
  onChange,
  single = false,
}: {
  en: boolean;
  value: string[];
  onChange: (v: string[]) => void;
  single?: boolean;
}) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-3">
        {value.map((url, i) => (
          <div
            key={i}
            className="relative w-32 overflow-hidden rounded-xl border border-border"
          >
            <img
              src={url}
              alt={(en ? "Photo " : "Фото ") + (i + 1)}
              className="aspect-square w-full object-cover"
            />
            <div className="flex items-center justify-between gap-1 p-1">
              {i === 0 ? (
                <span className="px-1 text-xs">{en ? "Cover" : "Обложка"}</span>
              ) : (
                <button
                  className={s.secondary + " px-3"}
                  type="button"
                  aria-label={en ? "Move up" : "Переместить выше"}
                  onClick={() => {
                    const next = [...value];
                    next.splice(i, 1);
                    next.splice(i - 1, 0, url);
                    onChange(next);
                  }}
                >
                  <ArrowUp aria-hidden />
                </button>
              )}
              <Remove
                en={en}
                click={() => onChange(value.filter((_, k) => k !== i))}
              />
            </div>
          </div>
        ))}
      </div>
      <label className="relative grid min-h-24 place-items-center rounded-xl border border-dashed border-muted-foreground/50 bg-muted/40 p-4 text-sm font-medium hover:bg-muted focus-within:ring-2">
        <span className="flex items-center gap-2">
          <Plus size={18} />
          {loading
            ? "…"
            : single
              ? en
                ? "Upload image"
                : "Загрузить изображение"
              : en
                ? "Add photos"
                : "Добавить фотографии"}
        </span>
        <input
          type="file"
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          multiple={!single}
          accept="image/png,image/jpeg,image/webp"
          disabled={loading}
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!files.length) return;
            setError("");
            setLoading(true);
            try {
              const urls = await Promise.all(
                files.map(
                  (file) =>
                    new Promise<string>((resolve, reject) => {
                      if (
                        !["image/jpeg", "image/png", "image/webp"].includes(
                          file.type,
                        )
                      )
                        return reject();
                      const reader = new FileReader();
                      reader.onload = () => resolve(String(reader.result));
                      reader.onerror = reject;
                      reader.readAsDataURL(file);
                    }),
                ),
              );
              onChange(single ? urls : [...value, ...urls]);
            } catch {
              setError(
                en ? "Use JPG, PNG or WebP." : "Выберите JPG, PNG или WebP.",
              );
            } finally {
              setLoading(false);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

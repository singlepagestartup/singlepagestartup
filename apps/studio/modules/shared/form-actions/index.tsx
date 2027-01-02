import { settingsFormStyles as s } from "@sps/shared-ui-shadcn/form/styles";

export function FormActions({
  en,
  onCancel,
  onSave,
  label = en ? "Save" : "Сохранить",
  error,
  message,
  disabled,
}: {
  en: boolean;
  onCancel?: () => void;
  onSave?: () => void;
  label?: string;
  error?: string;
  message?: string;
  disabled?: boolean;
}) {
  return (
    <div className="sticky bottom-2 z-10 flex min-w-0 flex-wrap items-center justify-end gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
      {error ? (
        <p
          role="alert"
          className="me-auto min-w-0 text-sm text-destructive [overflow-wrap:anywhere]"
        >
          {error}
        </p>
      ) : (
        message && (
          <p role="status" className="me-auto text-sm">
            {message}
          </p>
        )
      )}
      {onCancel && (
        <button type="button" className={s.secondary} onClick={onCancel}>
          {en ? "Cancel" : "Отмена"}
        </button>
      )}
      <button
        type={onSave ? "button" : "submit"}
        onClick={onSave}
        className={s.primary}
        disabled={disabled}
      >
        {label}
      </button>
    </div>
  );
}

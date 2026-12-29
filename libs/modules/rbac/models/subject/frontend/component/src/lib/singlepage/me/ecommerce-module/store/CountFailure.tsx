"use client";
interface ICountFailureProps {
  language: string;
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
}

export function CountFailure({
  language,
  error,
  retrying,
  onRetry,
}: ICountFailureProps) {
  const ru = language === "ru";
  const status = (error as { status?: number } | null)?.status;
  const denied = status === 401 || status === 403;
  return (
    <div role="alert" className="grid gap-2 text-sm text-destructive">
      <p>
        {denied
          ? ru
            ? "У вас нет доступа к этому показателю."
            : "You do not have access to this total."
          : ru
            ? "Не удалось загрузить показатель."
            : "Could not load this total."}
      </p>
      {!denied && (
        <button
          type="button"
          className="relative z-10 w-fit text-foreground underline underline-offset-4"
          disabled={retrying}
          onClick={onRetry}
        >
          {ru ? "Повторить" : "Retry"}
        </button>
      )}
    </div>
  );
}

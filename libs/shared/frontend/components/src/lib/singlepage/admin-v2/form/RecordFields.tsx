import { Input, Textarea } from "@sps/shared-ui-shadcn";

export function RecordFields({
  record,
  labels = {},
  language,
}: {
  record: object;
  labels?: Record<string, string>;
  language: string;
}) {
  const fields = new Map(Object.entries(record));
  const keys = new Set([...Object.keys(labels), ...fields.keys()]);
  return (
    <div className="grid gap-5">
      {Array.from(keys)
        .filter((key) => key !== "id" && fields.has(key))
        .map((key) => {
          const value = fields.get(key);
          const dateField = key === "createdAt" || key === "updatedAt";
          const label =
            labels[key] ??
            key
              .replace(/([a-z])([A-Z])/g, "$1 $2")
              .replace(/^./, (c) => c.toUpperCase());
          return (
            <label key={key} className="grid min-w-0 gap-2 text-sm font-medium">
              {label}
              {value !== null && typeof value === "object" && !dateField ? (
                <Textarea
                  readOnly
                  className="min-h-28 font-mono text-xs"
                  rows={8}
                  value={JSON.stringify(value, null, 2)}
                />
              ) : (
                <Input
                  readOnly
                  value={
                    dateField && value
                      ? new Date(value).toLocaleString(language)
                      : String(value ?? "—")
                  }
                />
              )}
            </label>
          );
        })}
    </div>
  );
}

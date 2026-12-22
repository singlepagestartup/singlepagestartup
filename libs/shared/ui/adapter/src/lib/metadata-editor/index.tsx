"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Input } from "@sps/shared-ui-shadcn/input";
import { Textarea } from "@sps/shared-ui-shadcn/textarea";
import {
  entityMetadataSchema,
  metadataSchema,
  type IEntityMetadata,
} from "@sps/shared-utils/metadata";

interface IMetadataEditorProps {
  languages: readonly { code: string; title: string }[];
  value: Record<string, unknown>;
  showSeo?: boolean;
  onChange: (value: Record<string, unknown>) => void;
  onValidityChange?: (valid: boolean) => void;
}

const fields = [
  { name: "title", label: "Title" },
  { name: "description", label: "Description" },
  { name: "keywords", label: "Keywords" },
] as const;

export function MetadataEditor({
  languages,
  value,
  showSeo = false,
  onChange,
  onValidityChange,
}: IMetadataEditorProps) {
  const id = useId();
  const [json, setJson] = useState<string>();
  const [pendingSeo, setPendingSeo] = useState<IEntityMetadata["seo"]>();
  const [keywordInputs, setKeywordInputs] = useState<Record<string, string>>(
    {},
  );
  const [error, setError] = useState("");
  const seo =
    pendingSeo ?? (showSeo ? (value.seo as IEntityMetadata["seo"]) : undefined);

  function update(
    field: (typeof fields)[number]["name"],
    locale: string,
    input: string,
  ) {
    const nextSeo = { ...seo };
    if (field === "keywords") {
      setKeywordInputs((previous) => ({ ...previous, [locale]: input }));
      const words = input
        .split(",")
        .map((word) => word.trim())
        .filter(Boolean);
      nextSeo.keywords = { ...seo?.keywords, [locale]: [...new Set(words)] };
    } else {
      nextSeo[field] = { ...seo?.[field], [locale]: input };
    }
    const result = entityMetadataSchema.safeParse({ ...value, seo: nextSeo });
    setJson(undefined);
    setPendingSeo(result.success ? undefined : nextSeo);
    setError(result.success ? "" : result.error.issues[0].message);
    onValidityChange?.(result.success);
    if (result.success) onChange(result.data);
  }

  function updateJson(input: string) {
    setJson(input);
    try {
      const schema = showSeo ? entityMetadataSchema : metadataSchema;
      const parsed = schema.parse(JSON.parse(input));
      setPendingSeo(undefined);
      setKeywordInputs({});
      setError("");
      onValidityChange?.(true);
      onChange(parsed);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Invalid metadata JSON",
      );
      onValidityChange?.(false);
    }
  }

  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <h3 id={id} className="text-sm font-medium">
        {showSeo ? "SEO metadata" : "Metadata"}
      </h3>
      {showSeo &&
        fields.map(({ name, label }) => (
          <div
            key={name}
            role="group"
            aria-labelledby={`${id}-${name}`}
            className="flex w-full flex-col gap-3 rounded-md border border-input p-3"
          >
            <p
              id={`${id}-${name}`}
              className="text-sm font-medium leading-none"
            >
              {label}
            </p>
            {languages.map(({ code, title }) => {
              const inputId = `${id}-${name}-${code}`;
              const props = {
                id: inputId,
                lang: code,
                value:
                  name === "keywords"
                    ? (keywordInputs[code] ??
                      seo?.keywords?.[code]?.join(", ") ??
                      "")
                    : (seo?.[name]?.[code] ?? ""),
                onChange: (
                  event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
                ) => update(name, code, event.target.value),
              };
              return (
                <div key={code} className="space-y-2">
                  <label
                    htmlFor={inputId}
                    className="text-sm font-medium leading-none"
                  >
                    {title}
                  </label>
                  {name === "description" ? (
                    <Textarea {...props} />
                  ) : (
                    <Input {...props} />
                  )}
                </div>
              );
            })}
            {name === "keywords" && (
              <p className="text-sm text-muted-foreground">
                Separate keywords with commas.
              </p>
            )}
          </div>
        ))}
      <details open={showSeo ? undefined : true}>
        <summary className="cursor-pointer text-sm font-medium">
          All metadata (JSON)
        </summary>
        <div className="mt-3 space-y-2">
          <label htmlFor={`${id}-json`} className="text-sm font-medium">
            Metadata JSON
          </label>
          <Textarea
            id={`${id}-json`}
            className="min-h-48 font-mono text-xs"
            value={
              json ??
              JSON.stringify(
                { ...value, ...(pendingSeo && { seo: pendingSeo }) },
                null,
                2,
              )
            }
            onChange={(event) => updateJson(event.target.value)}
          />
        </div>
      </details>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

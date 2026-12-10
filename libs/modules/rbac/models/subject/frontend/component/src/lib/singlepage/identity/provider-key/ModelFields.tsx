"use client";

import { useState } from "react";
import { Input, Button } from "@sps/shared-ui-shadcn";
import {
  providerCapability,
  type IProviderModelBinding,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { keyLabels } from "./labels";

const requiredRates = [
  "maxInputTokens",
  "maxOutputTokens",
  "maxCostUsd",
  "inputUsdPerMillion",
  "outputUsdPerMillion",
  "workMultiplier",
  "version",
] as const;
const optionalRates = [
  "cachedInputUsdPerMillion",
  "cacheWriteUsdPerMillion",
  "inputAudioUsdPerMillion",
  "audioUsdPerMinute",
] as const;

export function readModels(data: FormData) {
  return data.getAll("modelRow").map((id) => {
    const read = (field: string) =>
      String(data.get(id + "." + field) ?? "").trim();
    const terms = Object.fromEntries(
      [...requiredRates, ...optionalRates]
        .map((field) => [field, read(field)])
        .filter(([, value]) => value),
    );
    return {
      model: read("model"),
      capability: read("capability"),
      terms: {
        ...terms,
        settlementCurrency: "usd",
        maxInputTokens: Number(terms.maxInputTokens),
        maxOutputTokens: Number(terms.maxOutputTokens),
      },
    };
  });
}

export function ModelFields({
  language,
  models = [],
  required,
}: {
  language: string;
  models?: IProviderModelBinding[];
  required: boolean;
}) {
  const t = keyLabels(language);
  const [rows, setRows] = useState<
    Array<{ id: string; model?: IProviderModelBinding }>
  >(() =>
    models.length
      ? models.map((model, i) => ({ id: String(i), model }))
      : required
        ? [{ id: "0", model: undefined }]
        : [],
  );
  return (
    <fieldset className="grid gap-3">
      <legend className="font-medium">{t.models}</legend>
      {rows.length > 0 && (
        <p className="text-sm text-muted-foreground">{t.modelHelp}</p>
      )}
      {rows.map(({ id, model }) => {
        const rateInput = (
          field:
            (typeof requiredRates)[number] | (typeof optionalRates)[number],
          required: boolean,
        ) => (
          <label key={field} className="grid gap-1 text-sm">
            {t[field]}
            <Input
              name={id + "." + field}
              required={required}
              defaultValue={
                model?.terms[field] ??
                (field === "workMultiplier" ? "1" : undefined)
              }
              inputMode={
                field === "version"
                  ? "text"
                  : field.endsWith("Tokens")
                    ? "numeric"
                    : "decimal"
              }
            />
          </label>
        );
        return (
          <div key={id} className="grid gap-3 rounded-lg border p-3">
            <input type="hidden" name="modelRow" value={id} />
            <label className="grid gap-1 text-sm">
              {t.capability}
              <select
                className="rounded-md border bg-background p-2"
                name={id + ".capability"}
                defaultValue={model?.capability ?? "text"}
              >
                {providerCapability.options.map((value) => (
                  <option key={value} value={value}>
                    {t[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              {t.model}
              <Input
                name={id + ".model"}
                defaultValue={model?.model}
                required
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {requiredRates.map((field) => rateInput(field, true))}
            </div>
            <details>
              <summary className="cursor-pointer text-sm">{t.optional}</summary>
              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                {optionalRates.map((field) => rateInput(field, false))}
              </div>
            </details>
            {(!required || rows.length > 1) && (
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                onClick={() =>
                  setRows((current) => current.filter((row) => row.id !== id))
                }
              >
                {t.remove}
              </Button>
            )}
          </div>
        );
      })}
      <Button
        className="w-fit"
        type="button"
        variant="outline"
        onClick={() =>
          setRows((current) => [
            ...current,
            { id: crypto.randomUUID(), model: undefined },
          ])
        }
      >
        {t.addModel}
      </Button>
    </fieldset>
  );
}

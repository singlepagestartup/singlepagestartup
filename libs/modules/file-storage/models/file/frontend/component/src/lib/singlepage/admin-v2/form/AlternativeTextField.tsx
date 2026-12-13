"use client";

import { useId } from "react";
import { useController, type Control } from "react-hook-form";
import type { z } from "zod";
import type { insertSchema } from "@sps/file-storage/models/file/sdk/model";
import { internationalization } from "@sps/shared-configuration";
import { undeterminedLanguageCode } from "@sps/shared-utils/localized-text";
import { Checkbox, Input, Label } from "@sps/shared-ui-shadcn";

interface IAlternativeTextFieldProps {
  control: Control<z.input<typeof insertSchema>>;
}

export function AlternativeTextField(props: IAlternativeTextFieldProps) {
  const id = useId();
  const { field } = useController({ control: props.control, name: "alt" });
  const fields =
    typeof field.value === "string"
      ? { [undeterminedLanguageCode]: field.value }
      : (field.value ?? {});
  const languages = [...internationalization.languages];
  if (
    Object.hasOwn(fields, undeterminedLanguageCode) &&
    !languages.some(({ code }) => code === undeterminedLanguageCode)
  ) {
    languages.push({
      code: undeterminedLanguageCode,
      title: "Unspecified language",
    });
  }

  function change(code: string, value: string | undefined) {
    const updated = { ...fields };
    if (value === undefined) {
      delete updated[code];
    } else {
      updated[code] = value;
    }
    field.onChange(updated);
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-medium">Alternative text</legend>
      {languages.map(({ code, title }, index) => {
        const inputId = id + "-" + code;
        const decorativeId = inputId + "-decorative";
        const value = fields[code];
        const decorative = value === "";

        return (
          <div key={code} className="space-y-2">
            <Label htmlFor={inputId}>{title}</Label>
            <Input
              id={inputId}
              name={`alt.${code}`}
              ref={index === 0 ? field.ref : undefined}
              value={value ?? ""}
              onChange={(event) =>
                change(code, event.target.value || undefined)
              }
              onBlur={field.onBlur}
              disabled={decorative}
              placeholder="Describe the image"
            />
            <div className="flex items-center gap-2">
              <Checkbox
                id={decorativeId}
                checked={decorative}
                disabled={Boolean(value)}
                onCheckedChange={(checked) =>
                  change(code, checked === true ? "" : undefined)
                }
                onBlur={field.onBlur}
              />
              <Label htmlFor={decorativeId}>Decorative image ({title})</Label>
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}

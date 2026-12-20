"use client";

import { useId } from "react";
import { useController, type Control } from "react-hook-form";
import type { z } from "zod";
import type { insertSchema } from "@sps/file-storage/models/file/sdk/model";
import { internationalization } from "@sps/shared-configuration";
import { Input, Label } from "@sps/shared-ui-shadcn";
import { AlternativeTextField } from "./AlternativeTextField";

interface ISeoFieldsProps {
  control: Control<z.input<typeof insertSchema>>;
}

export function SeoFields({ control }: ISeoFieldsProps) {
  const id = useId();
  const { field } = useController({ control, name: "title" });
  const titles = field.value ?? {};

  return (
    <div className="space-y-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">Title</legend>
        {internationalization.languages.map(({ code, title }, index) => {
          const inputId = `${id}-${code}`;

          return (
            <div className="space-y-2" key={code}>
              <Label htmlFor={inputId}>Title ({title})</Label>
              <Input
                id={inputId}
                name={`title.${code}`}
                ref={index === 0 ? field.ref : undefined}
                value={titles[code] ?? ""}
                placeholder="Public file title"
                onBlur={field.onBlur}
                onChange={(event) => {
                  const updated = { ...titles };
                  if (event.target.value) {
                    updated[code] = event.target.value;
                  } else {
                    delete updated[code];
                  }
                  field.onChange(updated);
                }}
              />
            </div>
          );
        })}
      </fieldset>
      <AlternativeTextField control={control} />
    </div>
  );
}

"use client";

import type { UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import type {
  IModel,
  insertSchema,
} from "@sps/file-storage/models/file/sdk/model";
import { FormField } from "@sps/ui-adapter";
import { Component as FileMedia } from "../../default";

interface IFileSelectionFieldProps {
  data?: IModel;
  language: string;
  form: UseFormReturn<z.input<typeof insertSchema>>;
}

export function FileSelectionField(props: IFileSelectionFieldProps) {
  return (
    <div className="space-y-4">
      {props.data?.file ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Current file</p>
          <FileMedia
            data={props.data}
            dataSource="props"
            variant="default"
            language={props.language}
            isServer={false}
            containerClassName="max-h-64 overflow-hidden"
          />
        </div>
      ) : null}
      <FormField
        ui="shadcn"
        type="file"
        label={props.data?.file ? "Replace file" : "File"}
        name="file"
        form={props.form}
        placeholder="Select file"
      />
    </div>
  );
}

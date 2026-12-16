"use client";

import { useRecordCreation } from "@sps/shared-frontend-client-api";
import { Checkbox } from "@sps/shared-ui-shadcn";
import type { IPublicReadCheckboxProps } from "./interface";

export function PublicReadCheckbox(props: IPublicReadCheckboxProps) {
  const creation = useRecordCreation();
  if (!creation || props.id) return null;

  return (
    <label className="mr-auto flex cursor-pointer items-center gap-2 text-sm">
      <Checkbox
        name="publicRead"
        checked={creation.publicRead}
        onCheckedChange={(value) => creation.setPublicRead(value === true)}
        disabled={props.disabled}
      />
      {props.language === "ru"
        ? "Создать публичное GET-разрешение"
        : "Create a public GET permission"}
    </label>
  );
}

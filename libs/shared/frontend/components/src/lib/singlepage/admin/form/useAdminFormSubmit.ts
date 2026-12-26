"use client";

import { useCallback, useContext, useLayoutEffect, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useRecordCreation } from "@sps/shared-frontend-client-api";
import { FormChanges } from "./FormDialog";

interface IAdminForm {
  form?: Pick<UseFormReturn, "getValues" | "handleSubmit">;
  language: string;
  status?: "idle" | "pending" | "success" | "error";
  onSubmit?: (data: unknown) => void;
}

export function useAdminFormSubmit(
  { form, language, status, onSubmit }: IAdminForm,
  saveError?: string,
) {
  const checks = useContext(FormChanges);
  const publicRead = useRecordCreation()?.publicRead;
  const saved = useRef<string>(undefined);
  const submitted = useRef<string>(undefined);
  const getValues = form?.getValues;

  // Rich text and other custom controls also call setValue without shouldDirty.
  // Read values on open, submit and dismissal, without subscribing to each keystroke.
  const snapshot = useCallback(() => {
    return JSON.stringify([publicRead, getValues?.()], (_, value) => {
      if (value instanceof File)
        return [value.name, value.type, value.size, value.lastModified];
      // form.reset may rebuild the saved object in a different field order.
      if (value && typeof value === "object" && !Array.isArray(value))
        return Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        );
      return value;
    });
  }, [getValues, publicRead]);

  useLayoutEffect(() => {
    if (!checks || !getValues || !onSubmit) return;
    saved.current ??= snapshot();
    const check = () => (saved.current === snapshot() ? undefined : language);
    checks.add(check);
    return () => {
      checks.delete(check);
    };
  }, [checks, getValues, language, onSubmit, snapshot]);

  useLayoutEffect(() => {
    if (status === "error" || saveError) submitted.current = undefined;
    if (status === "success" && submitted.current !== undefined) {
      // A user may already be editing the next revision of the same record.
      saved.current = submitted.current;
      submitted.current = undefined;
    }
  }, [status, saveError]);

  if (!form || !onSubmit) return;
  return form.handleSubmit((data) => {
    if (checks) submitted.current = snapshot();
    return onSubmit(data);
  });
}

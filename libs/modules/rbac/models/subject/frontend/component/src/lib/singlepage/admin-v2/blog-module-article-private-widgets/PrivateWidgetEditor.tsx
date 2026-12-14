"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button, Form, Input } from "@sps/shared-ui-shadcn";
import { FormField } from "@sps/ui-adapter";
import type { IArticlePrivateWidgetPlacement } from "@sps/rbac/models/subject/sdk/model";
import { labels } from "./labels";

export interface IPrivateWidgetContent {
  title: Record<string, string>;
  description: Record<string, string>;
}

interface IProps {
  language: string;
  content?: Pick<
    IArticlePrivateWidgetPlacement["widget"],
    "title" | "description"
  >;
  orderIndex?: number;
  legend: string;
  saveLabel: string;
  saveDisabled?: boolean;
  onSave: (content: IPrivateWidgetContent, orderIndex: number) => Promise<void>;
  onSaveError?: (error: unknown) => string;
  close: () => void;
}

export function PrivateWidgetEditor({
  language,
  content,
  orderIndex,
  legend,
  saveLabel,
  saveDisabled,
  onSave,
  onSaveError,
  close,
}: IProps) {
  const text = labels(language);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const form = useForm({
    defaultValues: {
      title: {
        ru: content?.title?.ru ?? "",
        en: content?.title?.en ?? "",
      },
      description: {
        ru: content?.description?.ru ?? "",
        en: content?.description?.en ?? "",
      },
      orderIndex: orderIndex ?? 0,
    },
  });
  const languages =
    language.split("-")[0] === "ru"
      ? (["ru", "en"] as const)
      : (["en", "ru"] as const);
  const [locale, setLocale] = useState<"en" | "ru">(
    content &&
      !content.description?.[languages[0]] &&
      content.description?.[languages[1]]
      ? languages[1]
      : languages[0],
  );
  async function save() {
    const values = form.getValues();
    const title: Record<string, string> = {};
    const description: Record<string, string> = {};
    for (const code of languages) {
      const heading = values.title[code]?.trim();
      const body = values.description[code]?.trim();
      if (!heading && !body) {
        continue;
      }
      if (!body) {
        setLocale(code);
        setError(orderIndex === undefined ? text.textRequired : text.required);
        return;
      }
      if (heading) title[code] = heading;
      description[code] = body;
    }
    if (
      !Object.keys(description).length ||
      (orderIndex !== undefined &&
        (!Number.isSafeInteger(values.orderIndex) || values.orderIndex < 0))
    ) {
      setError(orderIndex === undefined ? text.textRequired : text.required);
      return;
    }
    setError("");
    setSaving(true);
    try {
      await onSave({ title, description }, values.orderIndex);
    } catch (issue) {
      setError(onSaveError?.(issue) ?? text.failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Form {...form}>
      <fieldset disabled={saving} className="space-y-4 rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">{legend}</legend>
        <div className="flex gap-2">
          {languages.map((code) => (
            <Button
              type="button"
              size="sm"
              key={code}
              variant={locale === code ? "default" : "outline"}
              aria-pressed={locale === code}
              onClick={() => setLocale(code)}
            >
              {code.toUpperCase()}
            </Button>
          ))}
        </div>
        <div key={locale} className="space-y-3">
          <FormField
            ui="shadcn"
            type="text"
            name={`title.${locale}`}
            label={text.heading}
            form={form}
            placeholder={text.heading}
          />
          <FormField
            ui="shadcn"
            type="tiptap"
            name={`description.${locale}`}
            label={text.text}
            form={form}
            placeholder={text.text}
            emptyValue=""
            disabled={saving}
          />
        </div>
        {orderIndex !== undefined ? (
          <label className="block space-y-2 text-sm font-medium">
            <span>{text.order}</span>
            <Input
              type="number"
              min={0}
              step={1}
              {...form.register("orderIndex", { valueAsNumber: true })}
            />
          </label>
        ) : null}
        {error ? <p role="alert">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={saving || saveDisabled}
            onClick={save}
          >
            {saving ? text.saving : saveLabel}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            {text.cancel}
          </Button>
        </div>
      </fieldset>
    </Form>
  );
}

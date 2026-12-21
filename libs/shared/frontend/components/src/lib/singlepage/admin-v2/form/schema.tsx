"use client";

import { useForm, useFormState, type UseFormReturn } from "react-hook-form";
import { useContext, useId, type ReactNode } from "react";
import { z } from "zod";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { Input, Textarea } from "@sps/shared-ui-shadcn";
import {
  type factory,
  type Provider as ApiProvider,
  invalidateRouteQueries,
  queryClient,
  RecordCreationProvider,
} from "@sps/shared-frontend-client-api";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import {
  canEditEditorRecord,
  matchesEditorRecord,
  EditorContext,
  EditorProvider,
  EditorUnavailable,
} from "./editor";
import { Component as Form } from "./Component";
import { Component as Skeleton } from "./Skeleton";
import type { IRelationSection } from "./relations";

export interface ISchemaFormProps<M extends { id: string }> {
  language: string;
  module: string;
  name: string;
  type: "model" | "relation";
  api: ReturnType<typeof factory<M>>;
  Provider: typeof ApiProvider;
  schema: z.ZodObject;
  variants?: readonly string[];
  data?: { id?: string };
  initialValues?: Record<string, unknown>;
  relationSections?: readonly IRelationSection[];
  formSections?: readonly IRelationSection[];
  fields?: readonly string[];
  invalidateOnSave?: readonly string[];
  renderField?: (props: {
    name: string;
    form: UseFormReturn<Record<string, string>>;
  }) => ReactNode | undefined;
}

function baseField(field: z.ZodType): z.ZodType {
  if (
    field instanceof z.ZodOptional ||
    field instanceof z.ZodNullable ||
    field instanceof z.ZodDefault
  ) {
    return baseField(field.unwrap() as z.ZodType);
  }
  return field;
}

function inputValue(field: z.ZodType, value: unknown) {
  if (value === undefined || value === null) return "";
  if (value instanceof Date) return value.toISOString();
  const kind = baseField(field).def.type;
  if (
    kind === "string" ||
    kind === "enum" ||
    kind === "number" ||
    kind === "date"
  )
    return String(value);
  return JSON.stringify(value, null, 2);
}

function parseValue(field: z.ZodType, value: string) {
  const base = baseField(field);
  if (value === "" && field.safeParse(null).success) return null;
  if (value === "" && field.safeParse(undefined).success) return undefined;
  if (base.def.type === "string" || base.def.type === "enum") return value;
  if (base.def.type === "date") return new Date(value);
  return JSON.parse(value);
}

function labelOf(key: string) {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}

function Editor<M extends { id: string }>({
  record,
  ...props
}: ISchemaFormProps<M> & { record?: M }) {
  const { api, schema } = props;
  const fieldPrefix = useId();
  const fields = (props.fields ?? Object.keys(schema.shape)).filter(
    (key) => !["id", "createdAt", "updatedAt"].includes(key),
  );
  const source = { ...props.initialValues, ...record };
  const form = useForm<Record<string, string>>({
    defaultValues: Object.fromEntries(
      fields.map((key) => [
        key,
        inputValue(schema.shape[key], Reflect.get(source, key)),
      ]),
    ),
  });
  const { dirtyFields } = useFormState({ control: form.control });
  const refresh = () =>
    Promise.all(
      (props.invalidateOnSave ?? [api.route]).map((route) =>
        invalidateRouteQueries(queryClient, route),
      ),
    );
  const create = api.create({
    params: { publicRead: false },
    reactQueryOptions: { onSuccess: refresh },
  });
  const update = api.update({
    id: record?.id ?? "",
    reactQueryOptions: { onSuccess: refresh },
  });
  const mutation = record ? update : create;
  const { status } = useGetAdminFormState({
    createEntity: create,
    updateEntity: update,
  });

  function submit(values: Record<string, string>) {
    const data: Record<string, unknown> = {};
    let invalid = false;
    for (const key of fields) {
      if (record && !dirtyFields[key]) continue;
      try {
        const field = schema.shape[key];
        const value = parseValue(field, values[key] ?? "");
        if (value !== undefined) {
          const parsed = field.safeParse(value);
          if (!parsed.success)
            throw new Error(parsed.error.issues[0]?.message ?? "Invalid value");
          data[key] = parsed.data;
        } else if (record && field.safeParse(null).success) {
          data[key] = null;
        }
      } catch (error) {
        invalid = true;
        form.setError(key, {
          message: error instanceof Error ? error.message : "Invalid value",
        });
      }
    }
    if (invalid) return;
    if (record) {
      if (Object.keys(data).length) update.mutate({ data, id: record.id });
    } else {
      const parsed = schema.safeParse(data);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          form.setError(String(issue.path[0] ?? "root"), {
            message: issue.message,
          });
        }
        return;
      }
      create.mutate({ data: parsed.data });
    }
  }

  return (
    <Form
      variant="admin-v2-form"
      isServer={false}
      language={props.language}
      module={props.module}
      name={props.name}
      type={props.type}
      id={record?.id}
      form={form}
      onSubmit={submit}
      status={status}
      relationSections={props.relationSections}
      formSections={props.formSections}
      footerStatus={
        mutation.error ? (
          <p role="alert" className="text-sm text-destructive">
            {String(mutation.error.message)}
          </p>
        ) : undefined
      }
    >
      <div className="grid gap-5">
        {fields.map((key) => {
          const field = schema.shape[key];
          const base = baseField(field);
          const choices =
            key === "variant" && props.variants !== undefined
              ? props.variants
              : base instanceof z.ZodEnum
                ? base.options
                : base.def.type === "boolean"
                  ? ["true", "false"]
                  : undefined;
          const savedValue = record && Reflect.get(record, key);
          const options =
            choices &&
            typeof savedValue === "string" &&
            !choices.includes(savedValue)
              ? [...choices, savedValue]
              : choices;
          const fieldId = `${fieldPrefix}-${key}`;
          const registration = form.register(key);
          const customField = props.renderField?.({ name: key, form });
          const textInput = ["string", "number", "date"].includes(
            base.def.type,
          );
          return (
            <div key={key} className="grid min-w-0 gap-2 text-sm font-medium">
              {customField ? (
                <span>{labelOf(key)}</span>
              ) : (
                <label htmlFor={fieldId}>{labelOf(key)}</label>
              )}
              {customField ??
                (options ? (
                  <select
                    id={fieldId}
                    className="rounded-md border bg-background p-2 text-sm"
                    {...registration}
                  >
                    <option value="">Select</option>
                    {options.map((value) => (
                      <option key={String(value)} value={String(value)}>
                        {String(value)}
                      </option>
                    ))}
                  </select>
                ) : textInput ? (
                  <Input id={fieldId} {...registration} />
                ) : (
                  <Textarea
                    id={fieldId}
                    {...registration}
                    className="min-h-24 font-mono text-xs"
                    spellCheck={false}
                  />
                ))}
              {form.formState.errors[key]?.message && (
                <span role="alert" className="text-sm text-destructive">
                  {form.formState.errors[key]?.message}
                </span>
              )}
            </div>
          );
        })}
        {form.formState.errors.root?.message && (
          <p role="alert" className="text-sm text-destructive">
            {form.formState.errors.root.message}
          </p>
        )}
      </div>
    </Form>
  );
}

function RecordEditor<M extends { id: string }>(
  props: ISchemaFormProps<M> & { id: string },
) {
  const editor = useContext(EditorContext);
  const query = props.api.findById({ id: props.id });
  if (query.isPending) return <Skeleton />;
  if (editor) {
    if (!canEditEditorRecord(editor, query.data, query.error)) {
      return <EditorUnavailable language={editor.language} />;
    }
    return (
      <EditorProvider<M> target={editor} useDelete={props.api.delete}>
        <Editor key={props.id} {...props} record={query.data} />
      </EditorProvider>
    );
  }
  const denied =
    query.error &&
    "status" in query.error &&
    [401, 403, 404].includes(Number(query.error.status));
  if (!query.data || query.data.id !== props.id || denied)
    return <p role="alert">Couldn’t load record.</p>;
  return (
    <>
      {query.isError && <p role="alert">Couldn’t refresh the record.</p>}
      <Editor key={props.id} {...props} record={query.data} />
    </>
  );
}

export function SchemaForm<M extends { id: string }>({
  Provider,
  ...props
}: ISchemaFormProps<M>) {
  const editor = useContext(EditorContext);
  const id = props.data?.id;
  if (
    editor &&
    (!matchesEditorRecord(editor, id) ||
      editor.module !== props.module ||
      editor.name !== props.name ||
      editor.kind !== props.type)
  ) {
    return <EditorUnavailable language={editor.language} />;
  }
  if (id && !UUID_VALUE_REGEX.test(id)) return <p>Record not found.</p>;
  return (
    <Provider>
      <RecordCreationProvider>
        {id ? (
          <RecordEditor key={id} id={id} Provider={Provider} {...props} />
        ) : (
          <Editor Provider={Provider} {...props} />
        )}
      </RecordCreationProvider>
    </Provider>
  );
}

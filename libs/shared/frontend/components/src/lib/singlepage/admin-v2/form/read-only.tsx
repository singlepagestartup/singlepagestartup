"use client";

import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { Component as Form } from "./Component";
import { RowFields } from "../table-row/Fields";
import type {
  IReadOnlyTableColumn,
  IReadOnlyTableQueryProps,
} from "../table/interface";

interface IReadOnlyFormProps<M extends { id: string }> {
  id: string;
  language: string;
  module: string;
  name: string;
  type: "model" | "relation";
  title: string;
  columns: readonly IReadOnlyTableColumn<M>[];
  useRecords: (props: IReadOnlyTableQueryProps) => {
    status: "pending" | "error" | "success";
    data?: M[];
    error?: unknown;
  };
}

function RecordForm<M extends { id: string }>({
  id,
  columns,
  useRecords,
  ...props
}: IReadOnlyFormProps<M>) {
  const { data, error, status } = useRecords({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: id }] },
      limit: 1,
    },
  });
  const record = data?.find((row) => row.id === id);
  const statusCode =
    error && typeof error === "object" && "status" in error
      ? error.status
      : undefined;
  if (status === "pending") return <p role="status">Loading record…</p>;
  if (
    status === "error" &&
    (!record || statusCode === 401 || statusCode === 403)
  )
    return <p role="alert">Couldn’t load the record.</p>;
  if (!record) return <p>Record not found.</p>;

  return (
    <Form {...props} id={record.id} variant="admin-v2-form" isServer={false}>
      <div className="grid gap-4">
        {status === "error" && <p role="alert">Couldn’t refresh the record.</p>}
        <RowFields
          fields={columns.map(({ label, cell }) => ({
            label,
            value: cell(record),
          }))}
        />
        <details>
          <summary className="cursor-pointer text-sm">Record data</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words text-xs">
            {JSON.stringify(record, null, 2)}
          </pre>
        </details>
      </div>
    </Form>
  );
}

export function ReadOnlyForm<M extends { id: string }>(
  props: IReadOnlyFormProps<M>,
) {
  return UUID_VALUE_REGEX.test(props.id) ? (
    <RecordForm key={props.id} {...props} />
  ) : (
    <p>Record not found.</p>
  );
}

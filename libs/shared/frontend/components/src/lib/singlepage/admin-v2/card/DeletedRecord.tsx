"use client";

import type { IAdminRecordsApi } from "../table-controller/Access";

interface IDeletedCardProps {
  api: IAdminRecordsApi;
  id: string;
  language: string;
}

export function DeletedRecord({ api, id, language }: IDeletedCardProps) {
  const ru = language === "ru";
  const { data, isLoading, isError } = api.findById({
    id,
    params: { deleted: "only" },
  });
  if (isLoading) return <p role="status">{ru ? "Загрузка…" : "Loading…"}</p>;
  if (
    isError ||
    !data ||
    typeof data !== "object" ||
    !("deletedAt" in data) ||
    !data.deletedAt
  ) {
    return (
      <p role="alert">
        {ru
          ? "Запись изменилась или недоступна."
          : "The record has changed or is unavailable."}
      </p>
    );
  }

  // Show technical and presentation fields only. Never mount an editor or a
  // public renderer for deleted content, or serialize arbitrary SDK fields.
  const fields = Object.entries(data).filter(
    ([key, value]) =>
      ([
        "id",
        "adminTitle",
        "title",
        "slug",
        "variant",
        "orderIndex",
        "createdAt",
        "updatedAt",
        "deletedAt",
      ].includes(key) ||
        key.endsWith("Id")) &&
      value != null,
  );
  return (
    <dl className="divide-y divide-border">
      {fields.map(([name, value]) => {
        let display = value;
        if (value instanceof Date) display = value.toLocaleString(language);
        else if (value && typeof value === "object") {
          const title = value as Record<string, unknown>;
          display = title[language] ?? title.en ?? title.ru;
        }
        return (
          (typeof display === "string" || typeof display === "number") && (
            <div
              key={name}
              className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]"
            >
              <dt className="break-words text-sm text-muted-foreground">
                {name}
              </dt>
              <dd className="break-words text-sm [overflow-wrap:anywhere]">
                {display}
              </dd>
            </div>
          )
        );
      })}
    </dl>
  );
}

import { variant, type IComponentProps } from "./interface";
import { ShieldCheck } from "lucide-react";
export function Component({ language }: IComponentProps) {
  const en = language === "en";
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.me-privacy"
      className="grid gap-3 rounded-2xl border border-border bg-card p-5"
    >
      <h2 className="flex items-center gap-3 text-xl font-semibold">
        <span className="grid size-10 place-items-center rounded-xl bg-muted">
          <ShieldCheck className="size-5 text-muted-foreground" aria-hidden />
        </span>
        {en ? "Materials and removal" : "Материалы и удаление"}
      </h2>
      <p className="max-w-prose text-sm leading-6 text-muted-foreground">
        {en
          ? "The service sends the materials needed to process your requests to external AI providers."
          : "Для выполнения ваших запросов сервис передаёт нужные материалы внешним ИИ-провайдерам."}
      </p>
      <div className="text-sm leading-6">
        <h3 className="font-medium">
          {en ? "Before you share a file" : "Перед отправкой файла"}
        </h3>
        <p className="mt-2 text-muted-foreground">
          {en
            ? "Remove passwords and personal details that aren’t needed for the task. Only share files you have permission to use."
            : "Уберите пароли и лишние персональные данные. Отправляйте только те файлы, на использование которых у вас есть разрешение."}
        </p>
      </div>
    </div>
  );
}

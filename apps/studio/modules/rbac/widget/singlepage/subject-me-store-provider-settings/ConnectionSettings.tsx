import type { IComponentProps } from "./interface";

export function ConnectionSettings({
  subjects,
  connections,
}: Pick<IComponentProps, "subjects" | "connections">) {
  return (
    <section className="grid gap-3 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-semibold">API-ключи сотрудников</h2>
      <p className="text-sm text-muted-foreground">
        Чтобы ввести, заменить или отозвать ключ, откройте «Сотрудники»,
        выберите агента и найдите раздел «API-ключ агента».
      </p>
      <dl className="grid gap-3">
        {subjects.map((subject) => {
          const key = connections.find(
            ({ subjectId }) => subjectId === subject.id,
          );
          return (
            <div key={subject.id} className="rounded-lg border p-3">
              <dt className="font-medium">{subject.name}</dt>
              <dd className="text-sm text-muted-foreground">
                {key?.state === "active"
                  ? `${key.provider} · ${key.label}`
                  : key?.state === "denied"
                    ? "Провайдер отклонил запрос"
                    : "Ключ не задан"}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

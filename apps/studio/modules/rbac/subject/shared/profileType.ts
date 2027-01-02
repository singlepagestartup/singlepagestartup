export function profileType(kind: string, en: boolean) {
  return kind === "agent"
    ? en
      ? "AI employee"
      : "ИИ-сотрудник"
    : en
      ? "Person"
      : "Человек";
}

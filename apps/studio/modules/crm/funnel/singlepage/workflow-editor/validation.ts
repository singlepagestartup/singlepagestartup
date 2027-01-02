import type {
  Workflow,
  WorkflowPerson,
  WorkflowStage,
} from "../../../shared/workflows";

export function stageErrors(stage: WorkflowStage, people: WorkflowPerson[]) {
  const errors: string[] = [];

  if (!stage.title.trim()) errors.push("Введите название этапа.");
  const assignee = people.find(({ id }) => id === stage.assignee);
  if (!assignee) errors.push("Выберите сотрудника.");
  if (stage.waitFor !== "none") {
    if (!Number.isSafeInteger(stage.waitHours) || stage.waitHours <= 0)
      errors.push("Введите срок ожидания в целых часах.");
    if (!stage.silenceOutcome) errors.push("Выберите исход при молчании.");

    const intervals = stage.reminders.trim()
      ? stage.reminders.split(",").map((value) => Number(value.trim()))
      : [];
    if (
      intervals.some(
        (value, index) =>
          !Number.isSafeInteger(value) ||
          value <= (intervals[index - 1] ?? 0) ||
          value >= stage.waitHours,
      )
    ) {
      errors.push(
        "Укажите часы напоминаний по возрастанию до истечения срока ожидания.",
      );
    }
  }

  return errors;
}

export function draftErrors(draft: Workflow) {
  const errors: string[] = [];

  if (!draft.title.trim()) errors.push("Введите название воронки.");
  if (!draft.applicability.trim())
    errors.push("Укажите, когда применять воронку.");
  if (!draft.goal.trim()) errors.push("Опишите цель воронки.");
  if (!draft.stages.some((stage) => !stage.archived))
    errors.push("Добавьте действующий этап.");

  return errors;
}

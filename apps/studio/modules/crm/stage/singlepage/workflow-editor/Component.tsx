import { variant, type IComponentProps } from "./interface";
import { Choice } from "../../../../shared/select";
import { OpenAIWorkModelPicker } from "@sps/ui-adapter/openai-work-model-picker";
import { Check } from "lucide-react";
import { useId } from "react";
import { fieldClass, secondaryClass } from "../../../shared/workflow-ui";
import {
  workflowEventLabels,
  workflowMaterialOptions,
  type IWorkflowTransition,
  type TWorkflowMaterial,
  type WorkflowEvent,
  type WorkflowStage,
} from "../../../shared/workflows";
import { Field } from "../../../shared/Field";
export function Component({
  stage,
  stages,
  people,
  newEmployeeHref,
  language,
  onChange,
}: IComponentProps) {
  const russian = language === "ru";
  const modelLabel = russian ? "Используемая модель" : "Model in use";
  const autoModelHint = russian
    ? "В режиме «Авто» применяется выбор клиента, если он доступен."
    : "Auto uses the customer's selection when available.";
  const materialsLanguage = russian ? "ru" : "en";
  const materialsId = useId();
  const agent = people.find(
    ({ id, kind }) => id === stage.assignee && kind === "agent",
  );
  const materials = stage.materials ?? [];
  const transitions = stage.transitions ?? [];
  const nextStages = stages.filter(
    (item) => item.id !== stage.id && !item.archived,
  );

  function patchTransition(id: string, patch: Partial<IWorkflowTransition>) {
    onChange({
      transitions: transitions.map((transition) =>
        transition.id === id ? { ...transition, ...patch } : transition,
      ),
    });
  }

  return (
    <fieldset
      data-module="crm"
      data-model="stage"
      data-variant={variant}
      data-ds-block="crm.stage.workflow-editor"
      data-id={stage.id}
      disabled={stage.archived}
      className="grid gap-6 disabled:opacity-65"
    >
      <Field label="Название этапа">
        <input
          className={fieldClass}
          value={stage.title}
          onChange={(event) => onChange({ title: event.currentTarget.value })}
          placeholder="На согласовании"
        />
      </Field>
      <Field
        label="Исполнитель этапа"
        hint="Назначается автоматически при переходе задачи на этот этап."
      >
        <Choice
          hideLabel
          search
          label="Исполнитель этапа"
          value={stage.assignee}
          options={[
            ["", "Выберите сотрудника"],
            ...people.map((p) => [p.id, p.name] as const),
          ]}
          onChange={(assignee) => onChange({ assignee })}
        />
      </Field>
      {!people.length && (
        <a
          href={newEmployeeHref}
          className="w-fit text-sm font-medium underline underline-offset-4"
        >
          Добавить сотрудника
        </a>
      )}
      <section className="grid gap-3.5 border-t border-border pt-5">
        <h4 className="text-sm font-semibold">Что делает исполнитель</h4>
        <Field label="Формат результата">
          <Choice
            search
            hideLabel
            label="Формат результата"
            value={stage.output ?? "chat"}
            options={[
              ["chat", "Ответ в чате"],
              ["file", "Файл"],
              ["image", "Изображение"],
              ["video", "Видео"],
              ["audio", "Аудио"],
            ]}
            onChange={(v) =>
              onChange({
                output: v as WorkflowStage["output"],
                provider:
                  (v === "image") === (stage.output === "image")
                    ? stage.provider
                    : undefined,
              })
            }
          />
        </Field>
        <Field
          label={modelLabel}
          hint={stage.provider ? undefined : autoModelHint}
        >
          <OpenAIWorkModelPicker
            kind={stage.output === "image" ? "image" : "text"}
            language={language}
            modelLabel={modelLabel}
            useStageTextDefault={stage.output !== "image"}
            value={stage.provider}
            disabled={stage.archived}
            onChange={(provider) => onChange({ provider })}
          />
        </Field>
        <Field label="Инструкция">
          <textarea
            className={`${fieldClass} min-h-24 leading-6`}
            value={stage.instruction}
            onChange={(event) =>
              onChange({ instruction: event.currentTarget.value })
            }
            placeholder="Опишите задачу агента на этом этапе."
          />
        </Field>
        {agent && (
          <fieldset
            lang={materialsLanguage}
            aria-describedby={`${materialsId}-hint`}
            className="grid gap-3 text-sm"
          >
            <legend className="font-medium">
              {russian ? "Обработка материалов" : "Material processing"}
            </legend>
            <p
              id={`${materialsId}-hint`}
              className="text-sm text-muted-foreground"
            >
              {russian
                ? "Выберите, как ИИ обрабатывает материалы перед ответом."
                : "Choose how AI processes materials before replying."}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                Object.keys(workflowMaterialOptions) as TWorkflowMaterial[]
              ).map((operation) => {
                const id = `${materialsId}-${operation}`;
                const { label, description } =
                  workflowMaterialOptions[operation][materialsLanguage];
                return (
                  <div
                    key={operation}
                    className="rounded-lg border border-border p-3"
                  >
                    <label
                      htmlFor={id}
                      className="flex cursor-pointer items-center gap-3 text-sm font-medium"
                    >
                      <input
                        id={id}
                        type="checkbox"
                        aria-describedby={`${id}-description`}
                        className="peer sr-only"
                        checked={materials.includes(operation)}
                        onChange={(event) =>
                          onChange({
                            materials: event.currentTarget.checked
                              ? [...materials, operation]
                              : materials.filter((item) => item !== operation),
                          })
                        }
                      />
                      <span
                        aria-hidden="true"
                        className="flex size-5 shrink-0 items-center justify-center rounded-sm border border-foreground/60 text-transparent peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed"
                      >
                        <Check className="size-4" />
                      </span>
                      {label}
                    </label>
                    <p
                      id={`${id}-description`}
                      className="mt-1 pl-8 text-xs leading-5 text-muted-foreground"
                    >
                      {description}
                    </p>
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}
        <div className="grid gap-3.5 lg:grid-cols-2">
          <Field label="Достаточное доказательство">
            <textarea
              className={`${fieldClass} min-h-20 leading-6`}
              value={stage.evidence}
              onChange={(event) =>
                onChange({ evidence: event.currentTarget.value })
              }
            />
          </Field>
          <Field label="Действие при нехватке данных">
            <textarea
              className={`${fieldClass} min-h-20 leading-6`}
              value={stage.missingData}
              onChange={(event) =>
                onChange({ missingData: event.currentTarget.value })
              }
            />
          </Field>
        </div>
      </section>
      <section className="grid gap-3.5 border-t border-border pt-5">
        <h4 className="text-sm font-semibold">Ожидание и напоминания</h4>
        <Field label="Событие ожидания">
          <Choice
            search
            hideLabel
            label="Событие ожидания"
            value={stage.waitFor}
            options={Object.entries(workflowEventLabels).filter(
              ([id]) => id !== "run-completed",
            )}
            onChange={(v) => onChange({ waitFor: v as WorkflowEvent })}
          />
        </Field>
        {stage.waitFor !== "none" && (
          <div className="grid gap-3.5 lg:grid-cols-3">
            <Field label="Срок ожидания, ч">
              <input
                className={fieldClass}
                value={stage.waitHours || ""}
                type="number"
                min={1}
                step={1}
                onChange={(event) =>
                  onChange({ waitHours: Number(event.currentTarget.value) })
                }
              />
            </Field>
            <Field
              label="Напоминания через, ч"
              hint="Через запятую. Например, 24, 48."
            >
              <input
                className={fieldClass}
                value={stage.reminders}
                onChange={(event) =>
                  onChange({ reminders: event.currentTarget.value })
                }
              />
            </Field>
            <Field label="Исход при молчании">
              <Choice
                search
                hideLabel
                label="Исход при молчании"
                value={stage.silenceOutcome}
                options={[
                  ["", "Выберите исход"],
                  ["completed", "Выполнено при наличии результата"],
                  ["closed", "Закрыто без результата"],
                ]}
                onChange={(v) =>
                  onChange({
                    silenceOutcome: v as WorkflowStage["silenceOutcome"],
                  })
                }
              />
            </Field>
          </div>
        )}
      </section>
      <section className="grid gap-3 border-t border-border pt-5">
        <h4 className="text-sm font-semibold">Переходы между этапами</h4>
        {transitions.map((transition) => (
          <div
            key={transition.id}
            className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2"
          >
            <Field label="Событие">
              <Choice
                search
                hideLabel
                label="Событие"
                value={transition.event}
                options={[
                  ["manual", "Запись менеджера"],
                  ...Object.entries(workflowEventLabels).filter(
                    ([id]) => id !== "none",
                  ),
                ]}
                onChange={(v) =>
                  patchTransition(transition.id, {
                    event: v as IWorkflowTransition["event"],
                  })
                }
              />
            </Field>
            <Field label="Следующий этап или исход">
              <Choice
                search
                hideLabel
                label="Следующий этап или исход"
                value={transition.destination}
                options={[
                  ...nextStages.map((x) => [x.id, x.title] as const),
                  ["completed", "Выполнено"],
                  ["closed", "Закрыто без результата"],
                ]}
                onChange={(destination) =>
                  patchTransition(transition.id, { destination })
                }
              />
            </Field>
            <button
              type="button"
              className={`${secondaryClass} w-fit`}
              onClick={() =>
                onChange({
                  transitions: transitions.filter(
                    ({ id }) => id !== transition.id,
                  ),
                })
              }
            >
              Удалить переход
            </button>
          </div>
        ))}
        <button
          type="button"
          className={`${secondaryClass} w-fit`}
          onClick={() =>
            onChange({
              transitions: [
                ...transitions,
                {
                  id: crypto.randomUUID(),
                  event: "manual",
                  destination: nextStages[0]?.id ?? "completed",
                },
              ],
            })
          }
        >
          Добавить переход
        </button>
      </section>
    </fieldset>
  );
}

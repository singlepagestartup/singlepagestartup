import Link from "next/link";
import { Button, Checkbox, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { OpenAIWorkModelPicker } from "@sps/ui-adapter/openai-work-model-picker";
import { Save, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import type {
  IFunnelStage,
  TFunnelKind,
} from "@sps/crm/models/funnel/sdk/model";
import type { IStoreTaskOptions } from "@sps/rbac/models/subject/sdk/model";
import { assigneeOptionGroups } from "../../../../../subject-me-crm-module-store-workspace/view-model";
import {
  Field,
  TextField,
} from "../../../../../subject-me-crm-module-store-workspace/Fields";
import { StageTrigger } from "./StageTrigger";

type TWaiting = NonNullable<IFunnelStage["waiting"]>;
export interface IStageEdit extends Partial<
  Omit<IFunnelStage, "waiting" | "skillIds">
> {
  waiting?: Partial<TWaiting>;
  reasoning?: NonNullable<IFunnelStage["provider"]>["reasoning"];
}
interface IStageEditorProps {
  stage: IFunnelStage;
  options: IStoreTaskOptions;
  employeesUrl: string;
  kind: TFunnelKind;
  language: string;
  canSave: boolean;
  singleStage?: boolean;
  canInvoiceOnApproval?: boolean;
  canRemove: boolean;
  onSave?: () => void;
  onRemove: () => void;
  onChange: (patch: IStageEdit) => void;
}

export function StageEditor({
  stage,
  options,
  employeesUrl,
  kind,
  language,
  canSave,
  singleStage,
  canInvoiceOnApproval,
  canRemove,
  onSave,
  onRemove,
  onChange,
}: IStageEditorProps) {
  const russian = language === "ru";
  const fileOutput = stage.output === "pdf" || stage.output === "image";
  const invoiceLabel = fileOutput
    ? russian
      ? "Выставить счёт после отправки черновика"
      : "Invoice after sending the preview"
    : russian
      ? "Выставить счёт после одобрения последнего черновика клиентом"
      : "Invoice after the customer approves the latest preview";
  const removeLabel = russian ? "Удалить этап" : "Delete stage";
  const modelLabel = russian ? "Используемая модель" : "Model in use";
  const decisionModelLabel = russian
    ? "Модель проверки этапа"
    : "Stage decision model";
  const autoModelHint = russian
    ? "В режиме «Авто» применяется выбор клиента, если он доступен."
    : "Auto uses the customer's selection when available.";
  const reminderId = useId();
  const waiting = stage.waiting;
  const deadlineSeconds = waiting?.deadlineSeconds;
  const reminderSchedule = deadlineSeconds !== undefined;
  const reminders =
    waiting?.reminderSeconds.map((seconds) => seconds / 3600).join(", ") ?? "";
  const agent = options.participants.find(
    ({ id, kind }) => kind === "ai" && id === stage.defaultAssigneeSubjectId,
  );
  const stageModels = agent && options.stageModelsByAssignee?.[agent.id];
  const modelKind = stage.output === "image" ? "image" : "text";
  const availableModelIds =
    stageModels?.[modelKind] ??
    (kind === "individual-service" ? [] : undefined);

  function patchWaiting(patch: Partial<TWaiting>) {
    onChange({ waiting: patch });
  }

  return (
    <>
      <div
        role="group"
        aria-label={russian ? "Действия с этапом" : "Stage actions"}
        className="flex flex-wrap justify-end gap-2"
      >
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={removeLabel}
          title={removeLabel}
          className="size-11 shrink-0 cursor-pointer rounded-xl border-border bg-card text-muted-foreground hover:border-destructive hover:bg-destructive-surface hover:text-destructive focus-visible:border-destructive focus-visible:bg-destructive-surface focus-visible:text-destructive"
          disabled={!canRemove}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
        {onSave && (
          <Button
            type="button"
            className={settingsFormStyles.primary}
            disabled={!canSave}
            onClick={onSave}
          >
            <Save aria-hidden="true" className="size-4" />
            {russian ? "Сохранить этап" : "Save stage"}
          </Button>
        )}
      </div>
      {!canRemove && onSave && !stage.ongoingChat && (
        <p className="text-sm text-muted-foreground">
          {russian
            ? "Чтобы удалить последний действующий этап, сначала добавьте и сохраните другой."
            : "Add and save another active stage before deleting this one."}
        </p>
      )}
      <fieldset
        disabled={stage.archived}
        className="grid gap-5 disabled:opacity-65"
      >
        <TextField
          label="Название этапа"
          value={stage.name}
          required
          onChange={(name) => onChange({ name })}
        />
        {kind !== "individual-service" && (
          <Field
            label={russian ? "Исполнитель этапа" : "Stage employee"}
            hint={
              russian
                ? "Назначается автоматически при переходе задачи на этот этап."
                : "Assigned when the task enters this stage."
            }
          >
            <Select
              ui="shadcn"
              className={settingsFormStyles.field}
              value={
                stage.defaultAssigneeSubjectId ??
                (stage.behavior === "external-event" ? "current" : "")
              }
              placeholder={
                russian ? "Выберите сотрудника" : "Choose an employee"
              }
              search={{
                placeholder: russian ? "Поиск исполнителя" : "Search employees",
                empty: russian
                  ? "Исполнитель не найден."
                  : "No matching employee.",
              }}
              onValueChange={(value) =>
                onChange({
                  defaultAssigneeSubjectId:
                    value === "current" ? undefined : value,
                })
              }
              disabled={stage.archived}
              options={
                stage.behavior === "external-event"
                  ? [
                      {
                        value: "current",
                        label: russian
                          ? "По текущему назначению"
                          : "Keep the current assignment",
                      },
                      ...assigneeOptionGroups(options.participants),
                    ]
                  : assigneeOptionGroups(options.participants)
              }
            />
          </Field>
        )}
        {!options.participants.some(
          (person) => kind !== "individual-service" || person.kind === "ai",
        ) &&
          options.canManageEmployees && (
            <Link
              className="text-sm font-medium underline"
              href={`${employeesUrl}/new`}
            >
              Добавить сотрудника
            </Link>
          )}
        <section className="grid gap-4 border-t border-border pt-5">
          <h2 className={settingsFormStyles.title}>Что делает исполнитель</h2>
          {!stage.behavior && (
            <Field label={russian ? "Формат результата" : "Result format"}>
              <Select
                ui="shadcn"
                className={settingsFormStyles.field}
                value={stage.output ?? "chat"}
                onValueChange={(selectedValue) => {
                  const output = selectedValue as IFunnelStage["output"];
                  onChange({
                    output,
                    ...((output === "chat" || !fileOutput) && {
                      invoiceAfterResult: undefined,
                    }),
                    ...((output === "image") !== (stage.output === "image") && {
                      provider: undefined,
                    }),
                  });
                }}
                disabled={stage.archived || stage.ongoingChat}
                options={[
                  { value: "chat", label: "Ответ в чате" },
                  {
                    value: "pdf",
                    label: "PDF",
                    disabled: kind !== "individual-service",
                  },
                  {
                    value: "image",
                    label: "Изображение",
                    disabled: kind !== "individual-service",
                  },
                ]}
              />
            </Field>
          )}
          {kind === "individual-service" &&
            singleStage &&
            !stage.behavior &&
            !fileOutput && (
              <div className="grid gap-1">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={stage.ongoingChat === true}
                    disabled={stage.archived}
                    onCheckedChange={(checked) =>
                      onChange(
                        checked === true
                          ? {
                              ongoingChat: true,
                              output: "chat",
                              evidenceInstruction: undefined,
                              missingDataInstruction: undefined,
                              decisionModelId: undefined,
                              invoiceAfterResult: undefined,
                              waiting: undefined,
                            }
                          : { ongoingChat: undefined },
                      )
                    }
                  />
                  {russian ? "Бессрочный диалог" : "Ongoing chat"}
                </label>
                <p className="text-sm text-muted-foreground">
                  {russian
                    ? "В предложении магазина выберите «За каждое выполненное действие». Клиент оплачивает расход токенов и может вернуться в чат после любой паузы."
                    : "Select “Per action” on the store offer. Customers pay for usage and can return after any break."}
                </p>
              </div>
            )}
          {kind === "individual-service" &&
            !stage.behavior &&
            !stage.ongoingChat &&
            (fileOutput ||
              canInvoiceOnApproval ||
              stage.invoiceAfterResult) && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={stage.invoiceAfterResult === true}
                  disabled={stage.archived}
                  onCheckedChange={(value) =>
                    onChange({
                      ...(!fileOutput && { output: "chat" }),
                      invoiceAfterResult: value === true || undefined,
                    })
                  }
                />
                {invoiceLabel}
              </label>
            )}
          {(!stage.behavior || agent) && (
            <Field
              label={modelLabel}
              hint={stage.provider ? undefined : autoModelHint}
            >
              <OpenAIWorkModelPicker
                kind={modelKind}
                language={language}
                modelLabel={modelLabel}
                useStageTextDefault={
                  modelKind === "text" && availableModelIds === undefined
                }
                availableModelIds={availableModelIds}
                value={stage.provider}
                disabled={stage.archived}
                onChange={(provider) =>
                  onChange(
                    provider && provider.modelId === stage.provider?.modelId
                      ? { reasoning: provider.reasoning }
                      : { provider },
                  )
                }
              />
            </Field>
          )}
          <TextField
            label="Инструкция"
            value={stage.instruction}
            multiline
            onChange={(instruction) => onChange({ instruction })}
          />
          {!stage.behavior && !stage.ongoingChat && (
            <div className="grid gap-4">
              {kind === "individual-service" && (
                <Field label={decisionModelLabel}>
                  <OpenAIWorkModelPicker
                    kind="decision"
                    language={language}
                    modelLabel={decisionModelLabel}
                    autoLabel={
                      russian ? "По настройкам сотрудника" : "Employee default"
                    }
                    availableModelIds={stageModels?.decision ?? []}
                    value={
                      stage.decisionModelId
                        ? { modelId: stage.decisionModelId }
                        : undefined
                    }
                    disabled={stage.archived}
                    onChange={(decision) =>
                      onChange({ decisionModelId: decision?.modelId })
                    }
                  />
                </Field>
              )}
              <TextField
                label="Когда переходить к следующему этапу"
                hint="Опишите условие, которое исполнитель проверит по переписке."
                value={stage.evidenceInstruction ?? ""}
                multiline
                onChange={(evidenceInstruction) =>
                  onChange({ evidenceInstruction })
                }
              />
              <TextField
                label="Что делать, пока условие не выполнено"
                value={stage.missingDataInstruction ?? ""}
                multiline
                onChange={(missingDataInstruction) =>
                  onChange({ missingDataInstruction })
                }
              />
            </div>
          )}
        </section>
        {!stage.behavior && !stage.ongoingChat && (
          <section className="grid gap-4 border-t border-border pt-5">
            <h2 className={settingsFormStyles.title}>Напоминания клиенту</h2>
            <div className="flex items-center gap-2">
              <Checkbox
                id={reminderId}
                className="size-5 border-input"
                disabled={stage.archived}
                checked={reminderSchedule}
                onCheckedChange={(checked) =>
                  onChange({
                    waiting:
                      checked === true
                        ? {
                            expectedEvent: "message",
                            deadlineSeconds: 48 * 3600,
                            reminderSeconds: [12 * 3600, 24 * 3600],
                            completionEvidence: [],
                            silenceOutcome: "closed-without-result",
                          }
                        : {
                            expectedEvent: "message",
                            reminderSeconds: [],
                            deadlineSeconds: undefined,
                            silenceOutcome: undefined,
                          },
                  })
                }
              />
              <label
                htmlFor={reminderId}
                className="cursor-pointer text-sm font-medium"
              >
                Напоминать, если клиент не ответил
              </label>
            </div>
            <fieldset
              disabled={!reminderSchedule}
              className="grid gap-3 disabled:opacity-60 sm:grid-cols-3"
            >
              <Field label="Срок ожидания, ч">
                <input
                  type="number"
                  min={1}
                  step={1}
                  className={settingsFormStyles.field}
                  value={deadlineSeconds ? deadlineSeconds / 3600 : ""}
                  onChange={(event) =>
                    patchWaiting({
                      deadlineSeconds: Number(event.currentTarget.value) * 3600,
                    })
                  }
                />
              </Field>
              <ReminderField
                key={reminderSchedule ? "enabled" : "disabled"}
                initialValue={reminders}
                onChange={(value) =>
                  patchWaiting({
                    reminderSeconds: value
                      ? value
                          .split(",")
                          .map((part) => Number(part.trim()) * 3600)
                      : [],
                  })
                }
              />
              <div className="grid content-start gap-3 text-sm">
                <span className="font-semibold">Исход при молчании</span>
                <span>
                  {waiting?.reminderSeconds.length
                    ? "Закрыто без результата"
                    : "Задача остаётся открытой"}
                </span>
              </div>
            </fieldset>
          </section>
        )}
        {kind !== "individual-service" && (
          <section className="grid gap-4 border-t border-border pt-5">
            <StageTrigger
              stage={stage}
              kind={kind}
              language={language}
              onChange={onChange}
            />
          </section>
        )}
      </fieldset>
    </>
  );
}

function ReminderField({
  initialValue,
  onChange,
}: {
  initialValue: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <Field
      label="Напоминания через, ч"
      hint="Числа через запятую. Например, 24, 48."
    >
      <input
        className={settingsFormStyles.field}
        value={draft ?? initialValue}
        onBlur={() => setDraft(undefined)}
        onChange={(event) => {
          setDraft(event.currentTarget.value);
          onChange(event.currentTarget.value);
        }}
      />
    </Field>
  );
}

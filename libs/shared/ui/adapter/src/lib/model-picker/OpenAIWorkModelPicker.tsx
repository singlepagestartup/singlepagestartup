"use client";

import {
  OPEN_AI_STAGE_TEXT_DEFAULT,
  openAIStageTextModel,
  providerModelDisplayName,
  OPEN_AI_STAGE_TEXT_MODEL_LABEL,
  OPEN_AI_STAGE_TEXT_REASONING,
  OPEN_AI_WORK_MODELS,
  type IOpenAIWorkModelSelection,
  type TProviderReasoningEffort,
} from "@sps/shared-utils/provider-models";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { useMemo } from "react";
import { ModelPicker } from ".";
import type { IModelPickerProps } from "./interface";

const reasoningLabels: Record<
  TProviderReasoningEffort,
  { label: string; labelRu: string }
> = {
  max: { label: "Maximum", labelRu: "Максимальный" },
  xhigh: { label: "Extra High", labelRu: "Очень высокий" },
  high: { label: "High", labelRu: "Высокий" },
  medium: { label: "Medium", labelRu: "Средний" },
  low: { label: "Low", labelRu: "Низкий" },
  minimal: { label: "Minimal", labelRu: "Минимальный" },
  none: { label: "Off", labelRu: "Выкл." },
};
const stageReasoningOptions = OPEN_AI_STAGE_TEXT_REASONING.map((value) => ({
  ...reasoningLabels[value],
  value,
}));

interface IOpenAIWorkModelPickerProps extends Pick<
  IModelPickerProps<TProviderReasoningEffort>,
  | "id"
  | "aria-describedby"
  | "disabled"
  | "modelTriggerClassName"
  | "reasoningTriggerClassName"
> {
  kind: keyof typeof OPEN_AI_WORK_MODELS | "decision";
  language: string;
  modelLabel: string;
  autoLabel?: string;
  useStageTextDefault?: boolean;
  availableModelIds?: readonly string[];
  value?: IOpenAIWorkModelSelection;
  onChange: (value: IOpenAIWorkModelSelection | undefined) => void;
}

export function OpenAIWorkModelPicker({
  kind,
  language,
  modelLabel,
  autoLabel = language === "ru" ? "Авто" : "Auto",
  modelTriggerClassName = `${settingsFormStyles.field} w-auto max-w-full`,
  reasoningTriggerClassName = `${settingsFormStyles.secondary} w-auto max-w-full`,
  useStageTextDefault,
  availableModelIds,
  value,
  onChange,
  ...field
}: IOpenAIWorkModelPickerProps) {
  const russian = language === "ru";
  const languageLabel = russian ? "labelRu" : "label";
  const modelId = value?.modelId ?? "auto";
  const modelGroups = useMemo(() => {
    const ids =
      availableModelIds ??
      (kind === "decision" ? [] : OPEN_AI_WORK_MODELS[kind]);
    return [
      {
        id: kind,
        title: availableModelIds
          ? russian
            ? "Модели сотрудника"
            : "Employee models"
          : "OpenAI",
        models: [...new Set(ids)].map((id) => ({
          id,
          name: providerModelDisplayName(id),
          description: id.includes("/") ? "OpenRouter" : "OpenAI API",
        })),
      },
    ];
  }, [availableModelIds, kind, russian]);
  const defaultEffort =
    reasoningLabels[OPEN_AI_STAGE_TEXT_DEFAULT.reasoning][languageLabel];
  const autoText =
    kind === "text" && useStageTextDefault
      ? `${autoLabel} · ${OPEN_AI_STAGE_TEXT_MODEL_LABEL} · ${defaultEffort}`
      : autoLabel;
  const stageTextModel =
    kind === "text" ? openAIStageTextModel(modelId) : undefined;
  const savedEffort =
    kind === "text" && !stageTextModel && value?.reasoning
      ? reasoningLabels[value.reasoning][languageLabel]
      : undefined;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <ModelPicker
        {...field}
        language={language}
        modelLabel={modelLabel}
        modelTriggerClassName={modelTriggerClassName}
        reasoningTriggerClassName={reasoningTriggerClassName}
        autoLabel={autoText}
        showModelId
        showModelDescription
        isLoadingModels={false}
        isSelectionUnavailable={
          modelId !== "auto" &&
          !modelGroups[0].models.some(({ id }) => id === modelId)
        }
        modelGroups={modelGroups}
        onModelChange={(selected) => {
          if (selected === modelId) {
            return;
          }
          if (selected === "auto") {
            onChange(undefined);
          } else {
            onChange(
              (kind === "text"
                ? openAIStageTextModel(selected)
                : undefined) ?? { modelId: selected },
            );
          }
        }}
        onReasoningChange={(reasoning) => onChange({ modelId, reasoning })}
        reasoningOptions={stageTextModel ? stageReasoningOptions : []}
        selectedModelId={modelId}
        selectedModelLabel={providerModelDisplayName(modelId)}
        selectedReasoning={
          value?.reasoning ??
          stageTextModel?.reasoning ??
          OPEN_AI_STAGE_TEXT_DEFAULT.reasoning
        }
      />
      {savedEffort && (
        <span className="text-xs font-normal text-muted-foreground">
          {russian
            ? `Режим рассуждения · ${savedEffort}`
            : `Thinking · ${savedEffort}`}
        </span>
      )}
    </div>
  );
}

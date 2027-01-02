import { useState } from "react";
import { ModelPicker } from "@sps/ui-adapter/model-picker";
import {
  openAIChatReasoning,
  openAIWorkModelIds,
  providerModelDisplayName,
  providerModelFavoriteId,
  type TProviderReasoningEffort,
} from "@sps/shared-utils/provider-models";
import { kit } from "./primitives";

const models = [
  {
    id: "text",
    title: "OpenAI",
    models: openAIWorkModelIds("text").map((id) => ({
      id,
      name: providerModelDisplayName(id),
      canonicalId: providerModelFavoriteId(id),
    })),
  },
];

const levels = [
  { label: "Auto", labelRu: "Авто", value: "auto" },
  { label: "Maximum", labelRu: "Максимальный", value: "max" },
  { label: "Extra High", labelRu: "Очень высокий", value: "xhigh" },
  { label: "High", labelRu: "Высокий", value: "high" },
  { label: "Medium", labelRu: "Средний", value: "medium" },
  { label: "Low", labelRu: "Низкий", value: "low" },
  { label: "Minimal", labelRu: "Минимальный", value: "minimal" },
  { label: "Off", labelRu: "Выкл.", value: "none" },
] as const;
export interface IChatModel {
  id: string;
  effort: TProviderReasoningEffort | "auto";
}
export const automatic: IChatModel = { id: "auto", effort: "auto" };

export function modelSummary({ id, effort }: IChatModel) {
  if (id === "auto") return "";
  const level = levels.find((option) => option.value === effort);
  return [providerModelDisplayName(id), effort !== "auto" && level?.labelRu]
    .filter(Boolean)
    .join(" · ");
}

export function ChatModel({
  value,
  onChange,
}: {
  value: IChatModel;
  onChange: (choice: IChatModel) => void;
}) {
  const [favorites, setFavorites] = useState<string[]>([]);
  const reasoning = openAIChatReasoning(value.id);
  const trigger = `min-h-10 min-w-0 max-w-full rounded-lg @max-[18rem]/chat:gap-1 @max-[18rem]/chat:px-1 @max-[18rem]/chat:[&>svg:first-child]:hidden @[28rem]/chat:max-w-44 text-xs font-medium ${kit.muted} hover:bg-[var(--workspace-brand-background)] hover:text-[var(--workspace-brand-foreground)] focus-visible:ring-0 ${kit.focus}`;
  return (
    <ModelPicker<IChatModel["effort"]>
      language="ru"
      modelLabel="Выбрать модель"
      autoLabel="Авто"
      reasoningControlLabel="Режим рассуждения"
      modelTriggerClassName={trigger}
      reasoningTriggerClassName={trigger}
      modelGroups={models}
      isLoadingModels={false}
      isSelectionUnavailable={false}
      selectedModelId={value.id}
      selectedModelLabel={providerModelDisplayName(value.id)}
      favoriteModelIds={favorites}
      onFavoriteToggle={(id) =>
        setFavorites((current) =>
          current.includes(id)
            ? current.filter((item) => item !== id)
            : [id, ...current],
        )
      }
      onModelChange={(id) => {
        if (id !== value.id) onChange({ id, effort: "auto" });
      }}
      reasoningOptions={
        reasoning
          ? levels.filter(
              (option) =>
                option.value === "auto" ||
                reasoning.supportedEfforts.includes(option.value),
            )
          : []
      }
      selectedReasoning={value.effort}
      onReasoningChange={(effort) => onChange({ ...value, effort })}
    />
  );
}

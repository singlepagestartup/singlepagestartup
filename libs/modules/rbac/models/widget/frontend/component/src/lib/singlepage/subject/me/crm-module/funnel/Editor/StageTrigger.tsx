import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import type {
  IFunnelStage,
  TEvidenceKind,
  TFunnelKind,
} from "@sps/crm/models/funnel/sdk/model";
import { Field } from "../../../../../subject-me-crm-module-store-workspace/Fields";

interface IStageTriggerProps {
  stage: IFunnelStage;
  kind: TFunnelKind;
  language: string;
  onChange: (patch: Partial<IFunnelStage>) => void;
}

export function StageTrigger({
  stage,
  kind,
  language,
  onChange,
}: IStageTriggerProps) {
  const russian = language === "ru";
  const allowed: { value: TEvidenceKind; label: string }[] = [
    {
      value: "external-event",
      label: russian
        ? "Событие из другого модуля"
        : "Event from another module",
    },
  ];
  if (kind === "individual-service") {
    allowed.push(
      {
        value: "result-accepted",
        label: russian
          ? "Клиент принял результат"
          : "Customer accepted the result",
      },
      {
        value: "file-access",
        label: russian
          ? "Клиенту открыт доступ к файлу"
          : "File released to the customer",
      },
    );
  }
  if (kind === "physical-order") {
    allowed.push({
      value: "delivery",
      label: russian ? "Подтверждена доставка" : "Delivery confirmed",
    });
  }
  const value =
    stage.behavior ??
    allowed.find(({ value }) =>
      stage.actions.some(
        (action) =>
          action.actors.includes("system") && action.evidence.includes(value),
      ),
    )?.value ??
    "manual";

  return (
    <Field
      label={russian ? "Условие перехода" : "Transition trigger"}
      hint={
        value === "external-event"
          ? russian
            ? "Подтверждение из связанного модуля завершит этап."
            : "Confirmation from the connected module completes the stage."
          : undefined
      }
    >
      <Select
        ui="shadcn"
        className={settingsFormStyles.field}
        value={value}
        disabled={stage.archived}
        options={[
          {
            value: "manual",
            label: russian ? "По решению исполнителя" : "Assignee decision",
          },
          ...allowed,
        ]}
        onValueChange={(selected) => {
          if (selected === value) {
            return;
          }
          const trigger = allowed.find(({ value }) => value === selected);
          onChange({
            behavior: selected === "external-event" ? selected : undefined,
            actions: trigger
              ? [
                  {
                    id: trigger.value,
                    name: trigger.label,
                    actors: ["system"],
                    evidence: [trigger.value],
                  },
                ]
              : [],
            ...(stage.waiting &&
              stage.waiting.expectedEvent !== selected && {
                waiting: undefined,
              }),
          });
        }}
      />
    </Field>
  );
}

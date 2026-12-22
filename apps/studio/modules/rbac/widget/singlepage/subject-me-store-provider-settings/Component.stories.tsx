import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Widget } from "../..";
import type { IConnection, IProviderExecution, IWorkBudget } from "./interface";

interface IPreviewProps {
  scenario:
    | "ready"
    | "empty"
    | "budget-exhausted"
    | "provider-denied"
    | "awaiting-reconciliation"
    | "access-denied";
}

const assistant = "Алекс";
const subjects = [
  {
    id: "north-router",
    name: "Агент OpenRouter",
    provider: "OpenRouter" as const,
    wallet: 30,
  },
  {
    id: "north-direct",
    name: "Агент OpenAI",
    provider: "OpenAI" as const,
    wallet: 0,
  },
];
const northConnections: IConnection[] = [
  {
    id: "conn-or",
    subjectId: "north-router",
    provider: "OpenRouter",
    label: "Север · OpenRouter",
    externalAccount: "sever-or-demo",
    version: 2,
    state: "active",
  },
  {
    id: "conn-oa",
    subjectId: "north-direct",
    provider: "OpenAI",
    label: "Север · OpenAI API",
    externalAccount: "sever-ai-demo",
    version: 1,
    state: "active",
  },
];
const firstExecution: IProviderExecution = {
  id: "EXEC-418-01",
  provider: "OpenRouter",
  subjectName: "Агент OpenRouter",
  connectionLabel: "Север · OpenRouter",
  connectionVersion: 2,
  externalAccount: "sever-or-demo",
  purpose: "Черновик стратегии",
  model: "openai/gpt-4.1-mini",
  state: "settled",
  reserve: 40,
  spend: 38,
  externalCost: "0.030",
  externalId: "gen-studio-418-01",
  units: { input: 2400, output: 620 },
  receipt: { id: "SPS-418-01", work: 38, delegated: 30 },
};
const uncertainExecution: IProviderExecution = {
  ...firstExecution,
  id: "EXEC-418-02",
  purpose: "Превью стратегии",
  state: "reconciling",
  spend: undefined,
  externalCost: undefined,
  externalId: undefined,
  receipt: undefined,
  units: undefined,
};
const settledSecondExecution = {
  spend: 26,
  units: { input: 1684, output: 322 },
};

function Preview({ scenario }: IPreviewProps) {
  const connections: IConnection[] = northConnections.map((connection) =>
    scenario === "provider-denied" && connection.subjectId === "north-router"
      ? { ...connection, state: "denied" }
      : connection,
  );
  const employee = subjects[0];
  const [wallet, setWallet] = useState(scenario === "empty" ? 218 : 180);
  const [limit, setLimit] = useState(
    scenario === "budget-exhausted" ? 50 : 100,
  );
  const [executions, setExecutions] = useState<IProviderExecution[]>(
    scenario === "empty"
      ? []
      : scenario === "awaiting-reconciliation"
        ? [uncertainExecution, firstExecution]
        : scenario === "provider-denied"
          ? [{ ...uncertainExecution, state: "denied" }, firstExecution]
          : [firstExecution],
  );
  const [feedback, setFeedback] = useState("");
  const spent = executions.reduce(
    (sum, execution) => sum + (execution.spend ?? 0),
    0,
  );
  const reserved = executions.reduce(
    (sum, execution) =>
      sum +
      (execution.state === "reserved" || execution.state === "reconciling"
        ? execution.reserve
        : 0),
    0,
  );
  const connection = connections.find(
    ({ subjectId }) => subjectId === employee.id,
  );
  const required = 40;
  const status: IWorkBudget["status"] = reserved
    ? "reconciling"
    : connection?.state !== "active"
      ? "waiting-provider"
      : Math.min(wallet, limit - spent) < required
        ? "waiting-budget"
        : "ready";
  const payer = "Кошелёк магазина";
  const budget: IWorkBudget = {
    taskId: "418-02",
    payer,
    wallet,
    limit,
    reserved,
    spent,
    required,
    status,
  };
  const delegated = (provider: string) =>
    executions.reduce(
      (sum, execution) =>
        sum +
        (execution.provider === provider
          ? (execution.receipt?.delegated ?? 0)
          : 0),
      0,
    );
  const operatorWallet = executions.reduce(
    (sum, execution) =>
      sum +
      (execution.receipt
        ? execution.receipt.work - execution.receipt.delegated
        : 0),
    0,
  );

  function reserve() {
    if (status !== "ready" || !connection) {
      setFeedback(
        status === "waiting-budget"
          ? "Резерв не создан. У задачи недостаточно средств."
          : "Вызов не отправлен.",
      );
      return;
    }
    const execution: IProviderExecution = {
      id: `EXEC-418-${String(executions.length + 1).padStart(2, "0")}`,
      provider: connection.provider,
      subjectName: employee.name,
      connectionLabel: connection.label,
      connectionVersion: connection.version,
      externalAccount: connection.externalAccount,
      purpose: "Превью стратегии",
      model: firstExecution.model,
      state: "reserved",
      reserve: required,
    };
    setExecutions((current) => [execution, ...current]);
    setFeedback(`Запуск ${execution.id} начат. В резерве ${required} SPS.`);
  }

  function reconcile(id: string) {
    const execution = executions.find((entry) => entry.id === id);
    if (
      !execution ||
      (execution.state !== "reserved" && execution.state !== "reconciling")
    )
      return;
    const estimated = execution.provider === "OpenAI";
    const externalCost = estimated ? "0.019" : "0.020";
    setExecutions((current) =>
      current.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              ...settledSecondExecution,
              state: "settled",
              externalCost,
              estimated,
              externalId: `${estimated ? "resp" : "gen"}-studio-${id.toLowerCase()}`,
              receipt: {
                id: id.replace("ATT", "SPS"),
                work: settledSecondExecution.spend,
                delegated: estimated ? 19 : 20,
              },
            }
          : entry,
      ),
    );
    setWallet((current) => current - settledSecondExecution.spend);
    setFeedback(
      `Расход ${settledSecondExecution.spend} SPS подтверждён. Освобождено ${execution.reserve - settledSecondExecution.spend} SPS.`,
    );
  }

  return (
    <Widget
      variant="subject-me-store-provider-settings"
      store="Мастерская «Север»"
      access={scenario === "access-denied" ? "denied" : "owner"}
      assistant={{ name: assistant, wallet: operatorWallet }}
      subjects={subjects.map((subject) => ({
        ...subject,
        wallet: delegated(subject.provider),
      }))}
      connections={connections}
      budget={budget}
      executions={executions}
      feedback={feedback}
      onSaveLimit={(next) => {
        setLimit(next);
        setFeedback(`Лимит задачи обновлён до ${next} SPS.`);
      }}
      onReserve={reserve}
      onReconcile={reconcile}
    />
  );
}

const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-store-provider-settings",
  title: "Modules/RBAC/Widget/Singlepage/subject-me-store-provider-settings",
  component: Preview,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <main>
        <Story />
      </main>
    ),
  ],
  args: { scenario: "ready" },
} satisfies Meta<typeof Preview>;
export default meta;

type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { scenario: "empty" } };
export const BudgetExhausted: Story = {
  args: { scenario: "budget-exhausted" },
};
export const ProviderDenied: Story = { args: { scenario: "provider-denied" } };
export const AwaitingReconciliation: Story = {
  args: { scenario: "awaiting-reconciliation" },
};
export const AccessDenied: Story = { args: { scenario: "access-denied" } };

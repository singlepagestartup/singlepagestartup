import Decimal from "decimal.js";
import type {
  IConnectionCommand,
  IProviderSettings,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { Service as Executions } from "../index";

function reportedAmount(value: string) {
  const amount = new Decimal(value);
  return amount.toFixed(Math.max(12, amount.decimalPlaces()));
}

export class ProviderConnections {
  constructor(private readonly executions: Executions) {}

  private get connections() {
    return this.executions.modules.rbac.subject.providerConnections;
  }

  associations(
    actorId: string,
    storeId: string | undefined,
    subjectId?: string,
  ) {
    return this.connections.associations(actorId, storeId, subjectId);
  }

  async list(
    actorId: string,
    storeId: string,
    before?: string,
  ): Promise<IProviderSettings> {
    const settings = await this.connections.list(actorId, storeId, before);
    const reservationIds = settings.operations
      .filter((row) => row.providerWork)
      .map((row) => row.id);
    const executions =
      await this.executions.byReservationTransactionIds(reservationIds);
    const byReservation = new Map(
      executions
        .filter((execution) => execution.storeId === storeId)
        .map((execution) => [execution.billingModuleTransactionId, execution]),
    );
    const operations = settings.operations.map(
      ({
        subjectTransactionId,
        executionId,
        providerWalletId,
        fundingPrecision,
        providerWork,
        ...row
      }) => {
        const receipt = {
          ...row,
          amount: reportedAmount(row.amount),
          advanceAmount: reportedAmount(row.advanceAmount),
          budget: row.budget === null ? null : reportedAmount(row.budget),
          runBudget:
            row.runBudget === null ? null : reportedAmount(row.runBudget),
        };
        if (!providerWork) {
          return { ...receipt, providerWork: null };
        }
        const execution = byReservation.get(receipt.id);
        if (!execution || execution.id !== executionId) {
          throw new Error(
            "Conflict error. Provider receipt has no linked execution",
          );
        }
        return {
          ...receipt,
          providerWork: {
            ...providerWork,
            executionId: execution.id,
            stepKey: execution.stepKey,
            eventId: execution.eventId,
            publicationId: execution.publicationId ?? undefined,
          },
        };
      },
    );
    return { ...settings, operations };
  }

  change(actorId: string, command: IConnectionCommand) {
    return this.connections.change(actorId, command);
  }
}

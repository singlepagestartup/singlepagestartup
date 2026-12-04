import Decimal from "decimal.js";
import { reservationConnectionCommand } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type {
  IConnectionCommand,
  IReservationConnectionCommand,
  IProviderSettings,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { Service as Executions } from "../index";

function reportedAmount(value: string) {
  const amount = new Decimal(value);
  return amount.toFixed(Math.max(12, amount.decimalPlaces()));
}

/** The original provider settings API names the execution associated with each reservation. */
export class ProviderConnections {
  constructor(private readonly executions: Executions) {}

  private get connections() {
    return this.executions.modules.rbac.subject.providerConnections;
  }

  associations(actorId: string, storeId: string) {
    return this.connections.associations(actorId, storeId);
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
        if (!execution) {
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

  async change(
    actorId: string,
    command: IConnectionCommand | IReservationConnectionCommand,
  ) {
    if (!("executionId" in command) || !command.executionId) {
      return this.connections.change(
        actorId,
        reservationConnectionCommand.parse(command),
      );
    }
    const { executionId, ...terms } = command;
    await this.connections.assertConnectionAccess(
      actorId,
      terms.storeId,
      terms.connectionId,
    );
    const execution = await this.executions.findExecution(executionId);
    if (
      !execution ||
      execution.storeId !== terms.storeId ||
      execution.providerConnectionId !== terms.connectionId
    ) {
      throw new Error("Not found. Provider reservation");
    }
    const reservationId = (
      await this.executions.transactionIds(execution.id)
    ).get("reservation");
    if (!reservationId) {
      throw new Error("Not found. Provider reservation");
    }
    return this.connections.change(actorId, {
      ...terms,
      reservationId,
    });
  }
}

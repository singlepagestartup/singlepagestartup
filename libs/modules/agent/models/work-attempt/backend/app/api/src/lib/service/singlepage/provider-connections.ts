import Decimal from "decimal.js";
import { reservationConnectionCommand } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type {
  IConnectionCommand,
  IReservationConnectionCommand,
  IProviderSettings,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { Service as WorkAttempts } from "../index";

function reportedAmount(value: string) {
  const amount = new Decimal(value);
  return amount.toFixed(Math.max(12, amount.decimalPlaces()));
}

/** The original provider settings API names the Agent attempt associated with each reservation. */
export class ProviderConnections {
  constructor(private readonly attempts: WorkAttempts) {}

  private get connections() {
    return this.attempts.modules.rbac.subject.providerConnections;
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
    const attempts =
      await this.attempts.byReservationTransactionIds(reservationIds);
    const byReservation = new Map(
      attempts
        .filter((attempt) => attempt.storeId === storeId)
        .map((attempt) => [attempt.billingModuleTransactionId, attempt]),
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
        const attempt = byReservation.get(receipt.id);
        if (!attempt) {
          throw new Error(
            "Conflict error. Provider receipt has no linked work attempt",
          );
        }
        return {
          ...receipt,
          providerWork: {
            ...providerWork,
            attemptId: attempt.id,
            stepKey: attempt.stepKey,
            eventId: attempt.eventId,
            publicationId: attempt.publicationId ?? undefined,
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
    if (!("attemptId" in command) || !command.attemptId) {
      return this.connections.change(
        actorId,
        reservationConnectionCommand.parse(command),
      );
    }
    const { attemptId, ...terms } = command;
    await this.connections.assertConnectionAccess(
      actorId,
      terms.storeId,
      terms.connectionId,
    );
    const [attempt] = await this.attempts.find({
      params: {
        filters: {
          and: [
            { column: "id", method: "eq", value: attemptId },
            { column: "storeId", method: "eq", value: terms.storeId },
            { column: "connectionId", method: "eq", value: terms.connectionId },
          ],
        },
        limit: 1,
      },
    });
    const reservationId =
      attempt &&
      (await this.attempts.transactionIds(attempt.id)).get("reservation");
    if (!reservationId) {
      throw new Error("Not found. Provider reservation");
    }
    return this.connections.change(actorId, {
      ...terms,
      reservationId,
    });
  }
}

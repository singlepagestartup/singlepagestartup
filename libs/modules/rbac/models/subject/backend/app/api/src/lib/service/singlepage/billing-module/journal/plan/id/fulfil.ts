import type { z } from "zod";
import type { journalPlanFulfilSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalPlanFulfilSchema>) {
    return this.command(
      actorId,
      "PlanFulfil",
      input,
      false,
      (book) =>
        book.allocate(book.require(input.transactionId, "fact"), [input]),
      input.transactionId,
    );
  }
}

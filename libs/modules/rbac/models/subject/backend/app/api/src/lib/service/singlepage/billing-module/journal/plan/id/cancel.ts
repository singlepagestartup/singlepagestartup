import type { z } from "zod";
import type { journalPlanCancelSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalPlanCancelSchema>) {
    return this.command(actorId, "PlanCancel", input, false, (book) =>
      book.finish(input.planId, "cancelled"),
    );
  }
}

import type { z } from "zod";
import type { journalPlanCopySchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalPlanCopySchema>) {
    return this.command(actorId, "PlanCopy", input, true, (book) =>
      book.copy(input.planId, input.eventDate),
    );
  }
}

import type { z } from "zod";
import type { journalPlanCompleteSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalPlanCompleteSchema>) {
    return this.command(actorId, "PlanComplete", input, false, (book) =>
      book.finish(input.planId, "done"),
    );
  }
}

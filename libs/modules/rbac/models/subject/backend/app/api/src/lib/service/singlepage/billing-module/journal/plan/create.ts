import type { z } from "zod";
import type { journalPlanCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalPlanCreateSchema>) {
    return this.command(actorId, "PlanCreate", input, true, (book) =>
      book.create(input, "planned"),
    );
  }
}

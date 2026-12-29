import type { z } from "zod";
import type { journalFactCorrectSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalFactCorrectSchema>) {
    return this.command(actorId, "FactCorrect", input, true, (book) =>
      book.replace(input.factId, input, input.allocations),
    );
  }
}

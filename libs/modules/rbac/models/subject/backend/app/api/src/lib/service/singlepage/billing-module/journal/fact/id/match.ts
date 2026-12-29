import type { z } from "zod";
import type { journalFactMatchSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalFactMatchSchema>) {
    return this.command(
      actorId,
      "FactMatch",
      input,
      false,
      (book) => book.replace(input.factId, input.postedId),
      input.postedId,
    );
  }
}

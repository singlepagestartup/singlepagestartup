import type { z } from "zod";
import type { journalFactCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalFactCreateSchema>) {
    return this.command(actorId, "FactCreate", input, true, (book) =>
      book.create(input, "recorded", input.allocations),
    );
  }
}

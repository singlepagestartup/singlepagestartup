import type { z } from "zod";
import type { journalFindSchema } from "@sps/rbac/models/subject/sdk/model";
import { JournalOperation } from "../../billing/journal";

export class Service extends JournalOperation {
  execute(actorId: string, input: z.output<typeof journalFindSchema>) {
    return this.read(actorId, input);
  }
}

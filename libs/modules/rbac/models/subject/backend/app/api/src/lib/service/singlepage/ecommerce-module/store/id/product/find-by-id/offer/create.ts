import type { z } from "zod";
import type { storeExistingProductOfferCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    input: z.output<typeof storeExistingProductOfferCreateSchema>,
  ) {
    return this.subject.storeProducts.createOffer(actorId, input);
  }
}

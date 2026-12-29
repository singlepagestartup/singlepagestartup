import type { customerWorkOfferScopeSchema } from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import type { Service as Subject } from "../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    _customerId: string,
    input: z.output<typeof customerWorkOfferScopeSchema>,
  ) {
    return this.subject.customerWork.availability(input);
  }
}

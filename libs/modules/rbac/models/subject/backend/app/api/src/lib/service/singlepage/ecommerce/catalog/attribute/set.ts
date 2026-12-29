import type { Service as Subject } from "../../../../index";
import type { ICatalogSetAttributeInput } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(subjectId: string, data: ICatalogSetAttributeInput) {
    return this.subject.ecommerceCatalog.setAttribute({ subjectId, data });
  }
}

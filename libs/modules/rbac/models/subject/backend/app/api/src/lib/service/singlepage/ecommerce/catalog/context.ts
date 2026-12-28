import type { Service as Subject } from "../../../index";

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  execute(subjectId: string) {
    return this.subject.ecommerceCatalog.context(subjectId);
  }
}

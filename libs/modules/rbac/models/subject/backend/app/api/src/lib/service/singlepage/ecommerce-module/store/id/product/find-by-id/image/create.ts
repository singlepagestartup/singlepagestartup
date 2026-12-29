import type { Service as Subject } from "../../../../../../index";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    scope: { storeId: string; productId: string },
    file: File,
  ) {
    return this.subject.storeProducts.uploadImage(actorId, scope, file);
  }
}

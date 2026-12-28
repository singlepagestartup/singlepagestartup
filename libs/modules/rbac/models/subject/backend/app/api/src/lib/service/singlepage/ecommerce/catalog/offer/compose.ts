import type { Service as Subject } from "../../../../index";
import type { IStoreProductCreateOfferInput } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

export class Service {
  constructor(protected readonly subject: Pick<Subject, "storeProducts">) {}
  async execute(
    subjectId: string,
    data: IStoreProductCreateOfferInput,
    images: File[],
  ) {
    return this.subject.storeProducts.createOffer(subjectId, data, images);
  }
}

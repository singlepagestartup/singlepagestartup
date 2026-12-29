import type { IIndexingSubmitInput } from "@sps/host/models/page/sdk/model";
import type { Service as Indexing } from "../../startup/indexing";
export class Service {
  constructor(protected readonly indexing: Indexing) {}
  async execute(input: IIndexingSubmitInput) {
    return this.indexing.submit(input.urls);
  }
}

import type { IIndexingPagesInput } from "@sps/host/models/page/sdk/model";
import type { Service as Indexing } from "../../startup/indexing";
export class Service {
  constructor(protected readonly indexing: Indexing) {}
  async execute(input: IIndexingPagesInput) {
    return this.indexing.pages(input);
  }
}

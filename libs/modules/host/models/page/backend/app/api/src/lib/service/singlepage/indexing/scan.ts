import type { Service as Indexing } from "../../startup/indexing";
export class Service {
  constructor(protected readonly indexing: Indexing) {}
  async execute() {
    return this.indexing.scan({ background: true });
  }
}

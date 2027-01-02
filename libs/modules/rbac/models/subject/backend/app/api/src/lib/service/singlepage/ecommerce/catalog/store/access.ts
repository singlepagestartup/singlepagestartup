import type { Service as Catalog, ICatalogResource, IMutation } from "..";

export class Service implements ICatalogResource {
  readonly entity = "stores";
  constructor(protected readonly catalog: Catalog) {}
  async authorize(props: IMutation) {
    const admin = props.operator === true;
    const subjectId = props.subjectId ?? "";
    if (props.method !== "POST")
      await this.catalog.assertWriteOwner(subjectId, "store", props.id!, admin);
  }
}

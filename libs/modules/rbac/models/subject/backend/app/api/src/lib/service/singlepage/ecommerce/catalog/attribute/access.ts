import type { Service as Catalog, ICatalogResource, IMutation } from "..";

export class Service implements ICatalogResource {
  readonly entity = "attributes";
  constructor(protected readonly catalog: Catalog) {}
  async authorize(props: IMutation) {
    const admin = props.operator === true;
    const subjectId = props.subjectId ?? "";
    if (props.method === "POST" && !admin)
      throw new Error(
        "Permission error. Create catalogue attributes through the scoped seller operation",
      );
    if (props.id)
      await this.catalog.assertAttribute(subjectId, props.id, admin);
  }
}

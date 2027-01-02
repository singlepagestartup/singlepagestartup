import type {
  Service as Catalog,
  ICatalogResource,
  IMutation,
  IRecord,
} from "..";

export class Service implements ICatalogResource {
  readonly entity = "products";
  constructor(protected readonly catalog: Catalog) {}
  async authorize(props: IMutation, previous?: IRecord) {
    const admin = props.operator === true;
    const subjectId = props.subjectId ?? "";
    const data = { ...previous, ...props.data };
    if (!admin) this.catalog.assertSellerProduct(data);
    if (props.method === "POST") {
      if (!admin)
        throw new Error(
          "Permission error. Create a seller product through a store offer",
        );
      return;
    }
    await this.catalog.assertWriteOwner(subjectId, "product", props.id!, admin);
    if (
      previous &&
      !admin &&
      (props.method === "DELETE" ||
        ["slug", "type", "kind"].some(
          (field) => data[field] !== previous[field],
        )) &&
      (await this.catalog.isArticleAccessProduct(previous.id))
    ) {
      throw new Error(
        "Permission error. Article access product identity and payment type are fixed",
      );
    }
  }
}

import type {
  Service as Catalog,
  ICatalogResource,
  IMutation,
  IRecord,
} from "..";

export class Service implements ICatalogResource {
  readonly entity = "stores-to-products-to-attributes";
  constructor(protected readonly catalog: Catalog) {}
  async authorize(props: IMutation, previous?: IRecord) {
    await this.catalog.checkAttributeLink(
      props,
      previous,
      "storesToProductsId",
      "offer",
    );
  }
}

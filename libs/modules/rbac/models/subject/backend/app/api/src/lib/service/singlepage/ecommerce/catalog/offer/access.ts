import type {
  Service as Catalog,
  ICatalogResource,
  IMutation,
  IRecord,
} from "..";

export class Service implements ICatalogResource {
  readonly entity = "stores-to-products";
  constructor(protected readonly catalog: Catalog) {}
  async authorize(props: IMutation, previous?: IRecord) {
    const admin = props.operator === true;
    const subjectId = props.subjectId ?? "";
    const data = { ...previous, ...props.data };
    for (const storeId of [
      ...new Set([previous?.storeId, data.storeId].filter(Boolean).map(String)),
    ]) {
      if (storeId !== props.scope?.storeId)
        await this.catalog.assertWriteOwner(subjectId, "store", storeId, admin);
    }
    if (!data.storeId || !data.productId) {
      throw new Error("Validation error. Offer endpoints are required");
    }
    if (
      previous &&
      (data.storeId !== previous.storeId ||
        data.productId !== previous.productId)
    ) {
      throw new Error("Validation error. Offer endpoints cannot be reassigned");
    }
    const product = await this.catalog.record(
      "products",
      String(data.productId),
    );
    if (!admin) this.catalog.assertSellerProduct(product);
    if (props.method === "POST") {
      await this.catalog.assertProductSupportsNewOffer(
        subjectId,
        String(data.storeId),
        String(data.productId),
        admin,
        true,
      );
    }
  }
}

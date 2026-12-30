import type {
  Service as Catalog,
  ICatalogResource,
  IMutation,
  IRecord,
} from "..";

export class Service implements ICatalogResource {
  readonly entity = "stores-to-products-to-stores-to-products";
  constructor(protected readonly catalog: Catalog) {}
  async authorize(props: IMutation, previous?: IRecord) {
    const admin = props.operator === true;
    const subjectId = props.subjectId ?? "";
    const data = { ...previous, ...props.data };
    if (
      props.scope &&
      !admin &&
      previous &&
      data.targetStoresToProductsId !== previous.targetStoresToProductsId
    )
      throw new Error("Permission error. A linked offer cannot be reassigned");

    if (!data.sourceStoresToProductsId || !data.targetStoresToProductsId) {
      throw new Error("Validation error. Service offer endpoints are required");
    }
    for (const link of previous ? [previous, data] : [data]) {
      const source = await this.catalog.record(
        "stores-to-products",
        String(link.sourceStoresToProductsId),
      );
      if (link.variant === "fulfilled-by") {
        await this.catalog.assertWriteOwner(
          subjectId,
          "offer",
          source.id,
          admin,
        );
      } else {
        await this.catalog.assertWriteOwner(
          subjectId,
          "product",
          String(source.productId),
          admin,
        );
      }
    }
  }
}

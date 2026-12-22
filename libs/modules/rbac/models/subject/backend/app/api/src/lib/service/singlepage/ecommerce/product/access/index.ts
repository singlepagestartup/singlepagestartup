import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";
import { route as offerRoute } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IOfferQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { SubjectServiceDependencies } from "../../../index";

interface IOfferReference {
  id: string;
  productId: string;
}

type TSubject = SubjectServiceDependencies<"isAuthorizedService">;

export class Service {
  constructor(private readonly subject: TSubject) {}

  async readableOffers<T extends IOfferReference>(
    subjectId: string | undefined,
    offers: readonly T[],
  ) {
    const allowed = await this.subject.isAuthorizedService.canReadRecords(
      subjectId,
      offers.flatMap(({ id, productId }) => [
        `${offerRoute}/${id}`,
        `${productRoute}/${productId}`,
      ]),
    );
    return offers.filter(
      ({ id, productId }) =>
        allowed.has(`${offerRoute}/${id}`) &&
        allowed.has(`${productRoute}/${productId}`),
    );
  }

  async readableProductIds(
    subjectId: string | undefined,
    productIds: readonly string[],
  ) {
    const allowed = await this.subject.isAuthorizedService.canReadRecords(
      subjectId,
      productIds.map((id) => `${productRoute}/${id}`),
    );
    return new Set(
      productIds.filter((id) => allowed.has(`${productRoute}/${id}`)),
    );
  }

  async offersById(ids: readonly string[]) {
    if (!ids.length) return [];
    return this.subject.modules.ecommerce.storesToProducts.find({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: [...new Set(ids)] }],
        },
      },
    });
  }

  async assertOffers(subjectId: string, ids: readonly string[]) {
    const unique = [...new Set(ids)];
    const offers = await this.readableOffers(
      subjectId,
      await this.offersById(unique),
    );
    if (offers.length !== unique.length)
      throw new Error("Not Found error. Store offer is unavailable");
  }

  async chooseOffers<T extends IOfferReference>(
    subjectId: string,
    candidates: readonly T[],
    selectedServiceIds: readonly string[],
  ) {
    const services = await this.offersById(selectedServiceIds);
    const readable = await this.readableOffers(subjectId, [
      ...candidates,
      ...services,
    ]);
    const visibleIds = new Set(readable.map(({ id }) => id));
    if (selectedServiceIds.some((id) => !visibleIds.has(id)))
      throw new Error("Not Found error. Store offer is unavailable");
    return candidates.filter(({ id }) => visibleIds.has(id));
  }

  async quoteProjection(subjectId: string, quotes: readonly IOfferQuote[]) {
    const knownOffers = new Map<string, IOfferReference>();
    const otherIds = new Set<string>();
    for (const quote of quotes) {
      knownOffers.set(quote.offerId, {
        id: quote.offerId,
        productId: quote.productId,
      });
      for (const entry of [...quote.charges, ...quote.serviceOptions]) {
        knownOffers.set(entry.offerId, {
          id: entry.offerId,
          productId: entry.productId,
        });
      }
      for (const id of [
        ...(quote.selectedServices ?? []).map(({ offerId }) => offerId),
        ...quote.issues.map(({ offerId }) => offerId),
        ...quote.serviceOptions.flatMap(
          ({ compatibleOfferIds }) => compatibleOfferIds ?? [],
        ),
      ]) {
        otherIds.add(id);
      }
    }
    const additional = await this.offersById(
      [...otherIds].filter((id) => !knownOffers.has(id)),
    );
    const visible = new Set(
      (
        await this.readableOffers(subjectId, [
          ...knownOffers.values(),
          ...additional,
        ])
      ).map(({ id }) => id),
    );
    return quotes.map((quote) => {
      if (
        !visible.has(quote.offerId) ||
        quote.charges.some(({ offerId }) => !visible.has(offerId)) ||
        quote.issues.some(({ offerId }) => !visible.has(offerId)) ||
        (quote.selectedServices ?? []).some(
          ({ offerId }) => !visible.has(offerId),
        )
      ) {
        throw new Error("Not Found error. Store offer is unavailable");
      }
      return {
        ...quote,
        serviceOptions: quote.serviceOptions
          .filter(({ offerId }) => visible.has(offerId))
          .map((option) => ({
            ...option,
            ...(option.compatibleOfferIds && {
              compatibleOfferIds: option.compatibleOfferIds.filter((id) =>
                visible.has(id),
              ),
            }),
          })),
      };
    });
  }
}

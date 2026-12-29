import { Service } from "./index";
import type { Repository } from "../../repository";

function fixture(
  props: {
    targetVariant?: string;
    targetProductId?: string;
    kind?: string;
  } = {},
) {
  const source = {
    id: "main",
    productId: "merchandise",
    storeId: "seller",
    variant: "default",
  };
  const target = {
    id: "contractor",
    productId: props.targetProductId ?? "delivery-service",
    storeId: "separate-contractor",
    variant: props.targetVariant ?? "default",
  };
  const repository = {
    lockTargetService: async () => {},
    find: async () => [],
    withWriteLock: async (operation: () => Promise<unknown>) => operation(),
    insert: async (data: unknown) => data,
  };
  const service = new Service(repository as unknown as Repository);
  Object.assign(service, {
    lockOfferProducts: async () => {},
    readers: async () => ({
      offers: { find: async () => [source, target] },
      products: {
        find: async () => [
          { id: source.productId, kind: "physical" },
          { id: target.productId, kind: props.kind ?? "service" },
        ],
      },
    }),
  });
  const create = (variant: string) =>
    service.create({
      data: {
        sourceStoresToProductsId: source.id,
        targetStoresToProductsId: target.id,
        variant,
      },
    });
  return { service, source, target, create, repository };
}

it.each(["delivery", "add-on"])(
  "allows a product %s contractor belonging to another store",
  async (variant) => {
    const { create, target } = fixture();
    await expect(create(variant)).resolves.toMatchObject({
      variant,
      targetStoresToProductsId: target.id,
    });
  },
);
it.each([{ targetVariant: "hidden" }, { kind: "physical" }])(
  "requires an active service target for delivery and add-ons: %o",
  async (props) => {
    await expect(fixture(props).create("delivery")).rejects.toThrow(
      "Validation error",
    );
  },
);
it("keeps the same-product provider invariant", async () => {
  await expect(
    fixture({ targetVariant: "provider" }).create("fulfilled-by"),
  ).rejects.toThrow("Provider must fulfill the same service product");
});
it("keeps a hidden source usable for its Product's shared service definition", async () => {
  const { create, source } = fixture();
  source.variant = "hidden";
  await expect(create("delivery")).resolves.toMatchObject({
    sourceStoresToProductsId: source.id,
  });
});

it("validates find-or-create misses through the owning insert hook", async () => {
  const { service, source, target } = fixture({ kind: "physical" });
  await expect(
    service.findOrCreate({
      data: {
        sourceStoresToProductsId: source.id,
        targetStoresToProductsId: target.id,
        variant: "delivery",
      },
    }),
  ).rejects.toThrow("Invalid source offer or service");
});

it("rejects a conflicting service definition in a JSON import", async () => {
  const { service, source, target, repository } = fixture({ kind: "physical" });
  const data = {
    id: "link",
    sourceStoresToProductsId: source.id,
    targetStoresToProductsId: target.id,
    variant: "delivery",
    recurrence: "first",
  };
  Object.assign(repository, {
    seed: (_props: unknown, validate: (value: typeof data) => Promise<void>) =>
      validate(data),
  });
  await expect(service.seed({ seeds: [] })).rejects.toThrow(
    "Invalid source offer or service",
  );
});

it("does not update a link whose merged definition is invalid", async () => {
  const { service, source, target, repository } = fixture({ kind: "physical" });
  const previous = {
    id: "link",
    sourceStoresToProductsId: source.id,
    targetStoresToProductsId: target.id,
    variant: "delivery",
    recurrence: "first",
  };
  Object.assign(repository, {
    lockById: jest.fn(async () => previous),
    updateFirstByField: async () => previous,
  });
  await expect(
    service.update({ id: previous.id, data: {} as any }),
  ).rejects.toThrow("Invalid source offer or service");
});

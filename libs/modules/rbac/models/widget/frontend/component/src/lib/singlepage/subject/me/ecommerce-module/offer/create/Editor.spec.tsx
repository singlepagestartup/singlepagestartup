/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  cleanup,
} from "@testing-library/react";
import type { ICatalogContext } from "@sps/rbac/models/subject/sdk/model";

const updateOffer = jest.fn();
const updateProduct = jest.fn();
const setAttribute = jest.fn();
const deleteAttribute = jest.fn();
const createLink = jest.fn();
const deleteLink = jest.fn();
let nextBox = 0;
jest.mock("@paralleldrive/cuid2", () => ({
  createId: () => `box-${++nextBox}`,
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleStoreFindByIdAttributeSet: () => ({
      mutateAsync: setAttribute,
      isPending: false,
    }),
    ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet: () => ({
      mutateAsync: setAttribute,
      isPending: false,
    }),
    ecommerceModuleStoreFindByIdOfferFindByIdUpdate: () => ({
      mutateAsync: updateOffer,
      isPending: false,
    }),
    ecommerceModuleCatalogProductUpdate: () => ({
      mutateAsync: updateProduct,
      isPending: false,
    }),
    ecommerceModuleStoreFindByIdAttributeFindByIdDelete: () => ({
      mutateAsync: deleteAttribute,
      isPending: false,
    }),
    ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate: () => ({
      mutateAsync: createLink,
      isPending: false,
    }),
    ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete: () => ({
      mutateAsync: deleteLink,
      isPending: false,
    }),
  },
}));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  catalogCreateOfferSchema: {
    shape: { settings: { parse: (value: unknown) => value } },
  },
}));
import { Editor } from "./Editor";

const context = {
  stores: [{ id: "store", title: { en: "Store" } }],
  products: [
    {
      id: "product",
      title: { en: "Wardrobe" },
      kind: "physical",
      singleUnitPerOrder: false,
    },
    {
      id: "delivery-product",
      title: { en: "Delivery" },
      kind: "service",
      type: "one_off",
    },
  ],
  currencies: [{ id: "rub", title: "RUB", minorUnitDigits: 2 }],
  offers: [
    {
      id: "offer",
      sku: "WARDROBE",
      storeId: "store",
      productId: "product",
      variant: "default",
      configurationKey: "oak",
      settings: {
        packages: [
          {
            count: 1,
            length_cm: "180",
            width_cm: "60",
            height_cm: "20",
            weight_kg: "30",
          },
        ],
      },
    },
    {
      id: "delivery",
      sku: "DELIVERY",
      storeId: "contractor",
      productId: "delivery-product",
      variant: "default",
      settings: {},
    },
  ],
  links: [],
  ownedProductIds: [],
  storeIdByProductId: {},
  attributes: [
    {
      id: "price",
      relationId: "price-link",
      owner: { type: "offer", id: "offer" },
      key: "price",
      type: "price",
      field: "number",
      number: "5000",
      text: "",
      currencyId: "rub",
    },
    {
      id: "stock",
      relationId: "stock-link",
      owner: { type: "offer", id: "offer" },
      key: "stock_quantity",
      type: "feature",
      field: "number",
      number: "3",
      text: "",
    },
  ],
} as unknown as ICatalogContext;

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const action of [
    updateOffer,
    updateProduct,
    setAttribute,
    deleteAttribute,
    createLink,
    deleteLink,
  ]) {
    action.mockResolvedValue({ id: "stored" });
  }
});
afterEach(cleanup);
function openEditor(editorContext = context) {
  const refresh = jest.fn().mockResolvedValue(undefined);
  render(
    <Editor
      subjectId="owner"
      storeId="store"
      context={editorContext}
      onRefresh={refresh}
    />,
  );
  fireEvent.click(screen.getByText("Edit existing offers, rates and services"));
  return refresh;
}

function chooseOption(field: string, option: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: field }), {
    key: "Enter",
  });
  fireEvent.keyDown(screen.getByRole("option", { name: option }), {
    key: "Enter",
  });
}

test.each([
  [false, "Result invoice", "fixed-result", true],
  [true, "At checkout", "in-cart", false],
] as const)(
  "updates a service offer's payment timing (initial acceptance setting %s)",
  async (initial, option, timing, expected) => {
    const offer = {
      ...context.offers[0],
      productId: "delivery-product",
      settings: {
        ...(initial && { workPaymentMode: "fixed-result" as const }),
      },
    };
    openEditor({ ...context, offers: [offer] });
    const trigger = screen.getByRole("combobox", {
      name: "When the customer pays",
    });
    const form = trigger.closest("form")!;
    expect(new FormData(form).get("paymentTiming")).toBe(
      initial ? "fixed-result" : "in-cart",
    );
    chooseOption("When the customer pays", option);
    expect(new FormData(form).get("paymentTiming")).toBe(timing);
    fireEvent.submit(form);
    await waitFor(() =>
      expect(updateOffer).toHaveBeenCalledWith(
        expect.objectContaining({
          ecommerceModuleStoreId: offer.storeId,
          ecommerceModuleOfferId: offer.id,
          data: expect.objectContaining({
            settings: expect.objectContaining({
              ...(expected && { workPaymentMode: "fixed-result" }),
            }),
          }),
        }),
      ),
    );
  },
);

test("editing an offer sends its actual price, stock and packaging through the owning SDKs", async () => {
  openEditor();
  expect(
    screen.queryByRole("checkbox", { name: "Limit to one unit per order" }),
  ).toBeNull();
  expect(
    screen.queryByRole("combobox", { name: /When the customer pays/ }),
  ).toBeNull();
  expect(screen.queryByLabelText(/Pickup point IDs/)).toBeNull();
  fireEvent.change(screen.getByLabelText("RUB"), {
    target: { value: "6200.25" },
  });
  fireEvent.change(screen.getByLabelText(/Warehouse stock/), {
    target: { value: "2" },
  });
  fireEvent.change(screen.getByLabelText("Box count"), {
    target: { value: "2" },
  });
  fireEvent.submit(
    screen
      .getByRole("button", { name: "Save offer settings, prices and stock" })
      .closest("form")!,
  );
  await waitFor(() =>
    expect(setAttribute).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "owner",
        ecommerceModuleStoreId: "store",
        ecommerceModuleOfferId: "offer",
        data: expect.objectContaining({
          key: "stock_quantity",
          number: "2",
        }),
      }),
    ),
  );
  expect(setAttribute).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        key: "price",
        number: "6200.25",
        currencyId: "rub",
      }),
    }),
  );
  expect(updateOffer).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "owner",
      ecommerceModuleStoreId: "store",
      ecommerceModuleOfferId: "offer",
      data: expect.objectContaining({
        settings: expect.objectContaining({
          packages: [expect.objectContaining({ count: 2, weight_kg: "30" })],
        }),
      }),
    }),
  );
});

test("the product owner can save a product quantity limit from the seller catalogue", async () => {
  const refresh = openEditor({ ...context, ownedProductIds: ["product"] });
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Limit to one unit per order" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Save product quantity limit" }),
  );
  await screen.findByText("Product quantity limit saved.");
  expect(updateProduct).toHaveBeenCalledWith({
    id: "owner",
    productId: "product",
    data: { singleUnitPerOrder: true },
  });
  expect(updateOffer).not.toHaveBeenCalled();
  expect(refresh).toHaveBeenCalled();
});

test("unlimited stock removes the stock attribute while archiving only changes availability", async () => {
  const refresh = openEditor();
  fireEvent.click(screen.getByLabelText("Unlimited stock"));
  fireEvent.submit(
    screen
      .getByRole("button", { name: "Save offer settings, prices and stock" })
      .closest("form")!,
  );
  await waitFor(() =>
    expect(deleteAttribute).toHaveBeenCalledWith({
      id: "owner",
      ecommerceModuleStoreId: "store",
      ecommerceModuleAttributeId: "stock",
    }),
  );
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  jest.clearAllMocks();
  fireEvent.click(screen.getByRole("button", { name: "Stop new sales" }));
  await waitFor(() =>
    expect(updateOffer).toHaveBeenCalledWith({
      id: "owner",
      ecommerceModuleStoreId: "store",
      ecommerceModuleOfferId: "offer",
      data: { variant: "hidden" },
    }),
  );
  expect(setAttribute).not.toHaveBeenCalled();
  expect(deleteAttribute).not.toHaveBeenCalled();
});

test("a viewer without product access cannot edit delivery and add-on links", () => {
  openEditor();
  expect(screen.queryByRole("button", { name: "Add service link" })).toBeNull();
  expect(screen.getByRole("combobox", { name: "Owner" })).toHaveTextContent(
    "Offer formula",
  );
  expect(screen.getByRole("textbox", { name: "Price formula" })).toBeEnabled();
});

test("saved rates and custom keys keep currency validation and the tariff payload", async () => {
  openEditor({
    ...context,
    attributes: [
      ...context.attributes,
      {
        id: "handling",
        relationId: "handling-link",
        owner: { type: "store", id: "store" },
        key: "handling",
        type: "feature",
        field: "number",
        number: "30",
        text: "",
        formula: null,
        currencyId: "rub",
      },
    ],
  });
  const save = screen.getByRole("button", { name: "Save rate or formula" });
  const form = save.closest("form")!;
  chooseOption("Owner", "This store’s rates");
  expect(
    screen.getByRole("combobox", { name: "Attribute key" }),
  ).toHaveTextContent("dispatch_fee");
  chooseOption("Attribute key", "handling");
  expect(screen.getByRole("textbox", { name: "Value" })).toHaveValue("30");
  expect(new FormData(form).get("currency")).toBe("rub");

  chooseOption("Currency", "No currency · percentage");
  expect(new FormData(form).get("currency")).toBe("");
  fireEvent.click(save);
  expect(setAttribute).not.toHaveBeenCalled();
  const currency = screen.getByRole("combobox", { name: "Currency" });
  expect(currency).toHaveFocus();
  expect(currency).toHaveAttribute("aria-invalid", "true");
  expect(currency).toHaveAccessibleDescription(
    "Choose a currency for this rate.",
  );
  chooseOption("Currency", "RUB");
  expect(currency).not.toHaveAttribute("aria-invalid");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(new FormData(form).get("currency")).toBe("rub");
  expect(form.checkValidity()).toBe(true);

  chooseOption("Attribute key", "Other rate key…");
  const customKey = screen.getByRole("textbox", { name: "Rate key" });
  expect(customKey).toBeRequired();
  expect(customKey).toHaveAttribute("pattern", "[a-z][a-z0-9_\\-]*");
  fireEvent.change(customKey, { target: { value: "handling_percent" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Value" }), {
    target: { value: "10" },
  });
  expect(form.checkValidity()).toBe(true);
  fireEvent.click(save);
  await screen.findByText("Catalogue attribute saved.");
  expect(setAttribute).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store",
    data: expect.objectContaining({
      key: "handling_percent",
      number: "10",
      currencyId: undefined,
    }),
  });
});

test("the product owner can link a contractor's offer to the product", async () => {
  openEditor({ ...context, ownedProductIds: ["product"] });
  fireEvent.change(screen.getByLabelText("Target offer"), {
    target: { value: "delivery" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Add service link" }).closest("form")!,
  );
  await waitFor(() =>
    expect(createLink).toHaveBeenCalledWith({
      id: "owner",
      ecommerceModuleStoreId: "store",
      ecommerceModuleOfferId: "offer",
      data: {
        targetStoresToProductsId: "delivery",
        variant: "delivery",
        recurrence: "first",
      },
    }),
  );
});

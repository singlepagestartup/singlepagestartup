/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { IStoreProductDetail } from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IStore } from "@sps/ecommerce/models/store/sdk/model";
import { cloneElement, type ReactNode } from "react";
import { ClientComponent } from "./ClientComponent";

const mockCatalog = jest.fn();
const mockUpdate = jest.fn();
const mockRead = jest.fn();
const mockUpdateRelation = jest.fn();
const mockUpload = jest.fn();
const mockReset = jest.fn();
let mockMutationState: { isError?: boolean; error?: { status: number } } = {};

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleCatalogContext: (...args: unknown[]) => mockCatalog(...args),
    ecommerceModuleStoreFindByIdDirectoryFind: () => ({
      data: {
        total: 1,
        items: [{ id: "green", keyTitle: "Colour", value: { en: "Green" } }],
      },
    }),
    ecommerceModuleStoreFindByIdProductFindById: () => mockRead(),
    ecommerceModuleStoreFindByIdProductFindByIdUpdate: () => ({
      ...mockMutationState,
      mutate: mockUpdate,
      mutateAsync: mockUpdateRelation,
      reset: mockReset,
    }),
    ecommerceModuleStoreFindByIdProductFindByIdImageCreate: () => ({
      mutateAsync: mockUpload,
    }),
  },
}));
jest.mock("../../StoreSection", () => ({
  StoreSection: ({ children }: { children: (session: object) => ReactNode }) =>
    children({
      access: {
        subjectId: "seller",
        store: { variants: ["owner"] },
      },
    }),
}));
jest.mock(
  "../../../../../../subject-me-crm-module-store-workspace/primitives",
  () => ({}),
);
jest.mock(
  "../../../../../../subject-me-crm-module-store-workspace/view-model",
  () => ({
    hasStatus: (
      error: { status?: number } | undefined,
      ...statuses: number[]
    ) => error?.status !== undefined && statuses.includes(error.status),
  }),
);
jest.mock("@sps/shared-frontend-client-utils", () => ({
  ...jest.requireActual("@sps/shared-frontend-client-utils"),
  formatCurrencyAmount: (amount: string) => amount,
  cn: (...parts: unknown[]) => parts.filter(Boolean).join(" "),
}));
jest.mock("@sps/ui-adapter", () => ({
  FilePreview: ({
    name,
    src,
    localFile,
  }: {
    name: string;
    src?: string;
    localFile?: File;
  }) => <span data-src={src}>{localFile?.name ?? name}</span>,
  Select: ({
    id,
    ui,
    name,
    disabled,
    value,
    defaultValue,
    options,
    onValueChange,
    "aria-label": label,
  }: {
    id: string;
    ui: string;
    name?: string;
    disabled: boolean;
    value?: string;
    defaultValue?: string;
    options: { label: string; value: string; disabled?: boolean }[];
    onValueChange?: (value: string) => void;
    "aria-label": string;
  }) => (
    <select
      id={id}
      name={name}
      aria-label={label}
      data-ui={ui}
      disabled={disabled}
      value={value}
      defaultValue={defaultValue}
      onChange={(event) => onValueChange?.(event.currentTarget.value)}
    >
      <option value="" />
      {options.map((option) => (
        <option
          key={option.value}
          value={option.value}
          disabled={option.disabled}
        >
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

const editor = (
  <ClientComponent
    widgetId="store-widget"
    ecommerceModuleStore={{ id: "store", slug: "shop" } as IStore}
    ecommerceModuleProductId="product"
    language="en"
  />
);

async function renderEditor(view = editor) {
  return act(async () => render(view));
}

function detail(): IStoreProductDetail {
  return {
    product: {
      id: "product",
      slug: "product",
      title: { ru: "Обложка" },
      adminTitle: "Cover",
      shortDescription: { ru: "Короткое описание" },
      description: { ru: "Старое описание" },
      kind: "physical",
      type: "one_off",
      updatedAt: "2026-11-01T00:00:00Z",
    },
    canEditProduct: true,
    offers: [
      {
        id: "offer-a",
        sku: "SKU-A",
        priceFormula: { expression: "base_price", editable: true },
        variant: "default",
        configurationKey: "",
        editable: true,
        prices: [],
      },
    ],
    productPrices: [],
    relations: {
      images: [
        {
          id: "image-1",
          fileId: "file-1",
          src: "/cover.jpg",
          title: "Cover photo",
          alt: null,
          orderIndex: 0,
          mimeType: "image/jpeg",
        },
        {
          id: "image-2",
          fileId: "file-2",
          src: "/alternate.jpg",
          title: "Alternate photo",
          alt: null,
          orderIndex: 1,
          mimeType: "image/jpeg",
        },
      ],
      categories: [
        {
          id: "link-1",
          categoryId: "category-1",
          slug: "books",
          title: { en: "Books" },
          adminTitle: "Books",
        },
      ],
      categoryOptions: [
        {
          id: "category-2",
          slug: "covers",
          title: { en: "Covers" },
          adminTitle: "Covers",
        },
      ],
      attributes: [
        {
          id: "attribute-link",
          offerId: "offer-a",
          attributeId: "attribute",
          key: "colour",
          label: "Colour",
          field: "string",
          type: "feature",
          value: { en: "Red", ru: "Красный" },
          editable: true,
          updatedAt: "2026-11-02T00:00:00Z",
        },
        {
          id: "formula-link",
          attributeId: "formula",
          key: "price_formula",
          label: "price_formula",
          field: "formula",
          type: "formula",
          value: "base_price",
          editable: false,
          updatedAt: "2026-11-02T00:00:00Z",
        },
        {
          id: "formula-version-link",
          attributeId: "formula-version",
          key: "formula_version",
          label: "Price formula version",
          field: "string",
          type: "feature",
          value: { en: "1" },
          editable: false,
          updatedAt: "2026-11-02T00:00:00Z",
        },
      ],
      attributeOptions: [
        { id: "size-key", key: "size", label: "Size", field: "number" },
      ],
      widgets: [
        {
          id: "widget-link",
          widgetId: "widget",
          title: "Details widget",
          kind: "presentation",
        },
      ],
      currencyOptions: [{ id: "rub", title: "RUB", symbol: "₽" }],
    },
  };
}

async function editDescription(text: string) {
  const field = (await screen.findByRole("textbox", {
    name: "Description",
  })) as HTMLElement & { editor: import("@tiptap/core").Editor };
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", marks: [{ type: "bold" }], text }],
      },
    ],
  };
  act(() => {
    field.editor.commands.setContent(doc);
  });
  return JSON.stringify(field.editor.getJSON());
}

function chooseTab(name: string) {
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
}

beforeAll(() => {
  // TipTap measures the selection on focus. jsdom has no layout engine.
  Object.defineProperties(Range.prototype, {
    getClientRects: { value: () => [], configurable: true },
    getBoundingClientRect: { value: () => new DOMRect(), configurable: true },
  });
  HTMLElement.prototype.scrollIntoView = jest.fn();
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockMutationState = {};
  mockCatalog.mockReturnValue({
    data: { attributes: [], currencies: [], offers: [] },
  });
  mockRead.mockReturnValue({ data: detail() });
  mockUpload.mockResolvedValue(detail());
  mockUpdateRelation.mockResolvedValue(detail());
});

it("assigns the service funnel to the whole product in this store", async () => {
  const data = detail();
  data.product.kind = "service";
  data.workflow = {
    funnelId: null,
    options: [{ id: "funnel-a", slug: "work", title: "Design service" }],
  };
  mockRead.mockReturnValue({ data });
  await renderEditor();
  fireEvent.change(screen.getByRole("combobox", { name: /Service funnel/ }), {
    target: { value: "funnel-a" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: { workflow: { funnelId: "funnel-a", expectedFunnelId: null } },
    },
    expect.anything(),
  );
});

it("labels offers with their saved prices and only saves the selected offer's draft", async () => {
  const data = detail();
  data.offers = [
    {
      ...data.offers[0],
      sku: "INTERNAL SKU",
      configurationKey: "05335294-1bdc-4191-adb3-814d1a88e985",
      prices: [
        {
          currencyId: "rub",
          currencyTitle: "RUB",
          currencySymbol: "₽",
          attributeId: "price-a",
          amount: "100",
          editable: true,
        },
      ],
    },
    {
      ...data.offers[0],
      id: "offer-b",
      prices: [
        {
          currencyId: "usd",
          currencyTitle: "USD",
          currencySymbol: "$",
          attributeId: "price-b",
          amount: "20.00",
          editable: true,
        },
      ],
    },
    {
      ...data.offers[0],
      id: "offer-formula",
      billingMode: "formula",
      editable: false,
    },
  ];
  mockRead.mockReturnValue({ data });
  await renderEditor();

  const select = screen.getByRole("combobox", { name: "Offer" });
  expect(select).toHaveAttribute("data-ui", "shadcn");
  expect(select).toHaveValue("offer-a");
  expect(
    within(select).getByRole("option", { name: "100 ₽ · Fixed price" }),
  ).toBeInTheDocument();
  expect(
    within(select).getByRole("option", { name: "20.00 $ · Fixed price" }),
  ).toBeInTheDocument();
  expect(
    within(select).getByRole("option", {
      name: "No price set · Formula-based pricing",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/INTERNAL SKU|05335294/)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("textbox", { name: "SKU" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Reset offer changes" }),
  ).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole("textbox", { name: "Price · RUB" }), {
    target: { value: "125" },
  });
  fireEvent.change(select, { target: { value: "offer-b" } });
  const save = screen.getByRole("button", { name: "Save changes" });
  expect(save).toBeDisabled();
  expect(
    within(select).getByRole("option", { name: /100 ₽.*Unsaved changes/ }),
  ).toBeInTheDocument();

  fireEvent.change(screen.getByRole("textbox", { name: "Price · USD" }), {
    target: { value: "22.25" },
  });
  fireEvent.click(save);
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        language: "en",
        offer: {
          id: "offer-b",
          prices: [
            {
              currencyId: "usd",
              attributeId: "price-b",
              expectedAmount: "20.00",
              amount: "22.25",
            },
          ],
        },
      },
    },
    expect.any(Object),
  );
  act(() => mockUpdate.mock.calls[0][1].onSuccess());
  fireEvent.change(select, { target: { value: "offer-a" } });
  expect(screen.getByRole("textbox", { name: "Price · RUB" })).toHaveValue(
    "125",
  );
  expect(mockUpdate).toHaveBeenCalledTimes(1);
});

it("selects the open offer by default and keeps a closed offer selected after an explicit choice", async () => {
  const data = detail();
  const activeOffer = data.offers[0];
  data.offers = [
    { ...activeOffer, id: "closed-offer", closedForNewOrders: true },
    activeOffer,
  ];
  mockRead.mockReturnValue({ data });
  const { rerender } = await renderEditor();

  const select = screen.getByRole("combobox", { name: "Offer" });
  expect(select).toHaveValue(activeOffer.id);
  expect(
    within(select).getByRole("option", {
      name: "No price set · Closed to new orders",
    }),
  ).toBeInTheDocument();

  fireEvent.change(select, { target: { value: "closed-offer" } });
  mockRead.mockReturnValue({
    data: { ...data, offers: [...data.offers].reverse() },
  });
  rerender(cloneElement(editor));
  expect(select).toHaveValue("closed-offer");
});

it("preserves translation drafts across tabs and sends only the edited locales and fields", async () => {
  await renderEditor();
  const language = screen.getByRole("tab", { name: "English" });
  expect(language).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("");
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "Cover in English" },
  });

  fireEvent.keyDown(screen.getByRole("tab", { name: "Russian" }), {
    key: "Enter",
  });
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Обложка");
  expect(
    await screen.findByRole("textbox", { name: "Description" }),
  ).toHaveTextContent("Старое описание");
  const formatted = await editDescription("Полное описание");

  chooseTab("Relations");
  expect(screen.getByRole("heading", { name: "Images" })).toBeVisible();
  chooseTab("Details and prices");
  chooseTab("English");
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Cover in English",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        translations: {
          expectedUpdatedAt: "2026-11-01T00:00:00Z",
          entries: {
            en: { title: "Cover in English" },
            ru: { description: formatted },
          },
        },
      },
    },
    expect.any(Object),
  );
});

it("selects the exact offer for attributes while keeping the product characteristics visible across SKUs", async () => {
  const data = detail();
  data.canEditProduct = false;
  data.offers.push({ ...data.offers[0], id: "offer-b", sku: "SKU-B" });
  mockRead.mockReturnValue({ data });
  await renderEditor();
  chooseTab("Relations");
  expect(screen.getByRole("form", { name: "Colour" })).toBeVisible();
  fireEvent.change(
    screen.getByRole("combobox", { name: "Offer for attributes" }),
    { target: { value: "offer-b" } },
  );
  expect(screen.queryByRole("form", { name: "Colour" })).toBeNull();
  expect(screen.getByText("base_price")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Add from directory" }));
  fireEvent.click(screen.getByRole("option", { name: /Green/ }));
  await waitFor(() =>
    expect(mockUpdateRelation).toHaveBeenCalledWith({
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        relation: {
          kind: "attach-attribute",
          offerId: "offer-b",
          attributeId: "green",
        },
      },
    }),
  );
});

it("shows catalog links and sends the selected attribute's offer ID when saving", async () => {
  await renderEditor();
  chooseTab("Relations");
  expect(screen.getByText("Cover photo")).toHaveAttribute(
    "data-src",
    "/cover.jpg",
  );
  expect(screen.getByText("Books")).toBeVisible();
  expect(screen.getByText("Details widget")).toBeVisible();
  const cover = screen.getByText("Cover photo");
  expect(
    cover.closest('[data-module="file-storage"][data-model="file"]'),
  ).toHaveAttribute("data-id", "file-1");
  expect(
    cover.closest(
      '[data-module="ecommerce"][data-relation="products-to-file-storage-module-files"]',
    ),
  ).toHaveAttribute("data-id", "image-1");
  const presentation = screen.getByText("Details widget");
  expect(
    presentation.closest(
      '[data-module="website-builder"][data-model="widget"]',
    ),
  ).toHaveAttribute("data-id", "widget");
  expect(
    presentation.closest(
      '[data-module="ecommerce"][data-relation="products-to-website-builder-module-widgets"]',
    ),
  ).toHaveAttribute("data-id", "widget-link");
  expect(screen.getByText("Price calculation formula")).toBeVisible();
  expect(screen.getByText("base_price")).toBeVisible();
  expect(screen.queryByText("price_formula")).toBeNull();
  expect(screen.queryByText("Price formula version")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Funnels" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Orders" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Linked offers" })).toBeNull();

  expect(
    screen.getByRole("button", { name: "Move up · Cover photo" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Move down · Cover photo" }),
  );
  expect(mockUpdateRelation).toHaveBeenLastCalledWith({
    id: "seller",
    ecommerceModuleStoreId: "store",
    ecommerceModuleProductId: "product",
    data: {
      relation: { kind: "move-image", id: "image-1", direction: "down" },
    },
  });
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Links updated."),
  );

  const file = new File(["image"], "new-cover.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText("Add photos"), {
    target: { files: [file] },
  });
  expect(screen.getByText("new-cover.png")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Save photos" }));
  expect(mockUpload).toHaveBeenCalledWith({
    id: "seller",
    ecommerceModuleStoreId: "store",
    ecommerceModuleProductId: "product",
    file,
  });
  await waitFor(() => expect(screen.queryByText("new-cover.png")).toBeNull());

  fireEvent.change(screen.getByRole("combobox", { name: "New category" }), {
    target: { value: "category-2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add category" }));
  expect(mockUpdateRelation).toHaveBeenLastCalledWith({
    id: "seller",
    ecommerceModuleStoreId: "store",
    ecommerceModuleProductId: "product",
    data: { relation: { kind: "add-category", categoryId: "category-2" } },
  });
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Links updated."),
  );

  const colour = screen.getByRole("form", { name: "Colour" });
  fireEvent.change(within(colour).getByRole("textbox", { name: "English" }), {
    target: { value: "Blue" },
  });
  fireEvent.click(within(colour).getByRole("button", { name: "Save" }));
  expect(mockUpdateRelation).toHaveBeenLastCalledWith({
    id: "seller",
    ecommerceModuleStoreId: "store",
    ecommerceModuleProductId: "product",
    data: {
      relation: {
        kind: "update-attribute",
        offerId: "offer-a",
        id: "attribute-link",
        expectedUpdatedAt: "2026-11-02T00:00:00Z",
        value: { en: "Blue", ru: "Красный" },
      },
    },
  });
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Links updated."),
  );
});

it("starts with a blank offer price and leaves the inherited price out of the editor", async () => {
  const data = detail();
  data.productPrices = [
    {
      attributeId: "legacy-price",
      currencyId: "usd",
      currencyTitle: "USD",
      currencySymbol: "$",
      amount: "350",
      editable: true,
    },
  ];
  mockRead.mockReturnValue({ data });
  await renderEditor();
  const offer = screen.getByRole("region", { name: "Store offer" });
  expect(screen.queryByRole("heading", { name: "Product prices" })).toBeNull();
  expect(within(offer).queryByRole("combobox", { name: "Offer" })).toBeNull();
  expect(within(offer).getByRole("textbox", { name: "Price" })).toHaveValue("");
  fireEvent.change(within(offer).getByRole("combobox", { name: "Currency" }), {
    target: { value: "rub" },
  });
  fireEvent.change(
    within(offer).getByRole("textbox", { name: "Price · RUB" }),
    {
      target: { value: "950,50" },
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        language: "en",
        offer: {
          id: "offer-a",
          prices: [],
          newPrices: [{ currencyId: "rub", amount: "950.50" }],
        },
      },
    },
    expect.any(Object),
  );
});

it("stages a removal, permits undo and saves the visible revision with other price changes", async () => {
  const data = detail();
  data.offers[0].prices = [
    {
      attributeId: "price-rub",
      currencyId: "rub",
      currencyTitle: "RUB",
      currencySymbol: "₽",
      amount: "500",
      editable: true,
    },
    {
      attributeId: "price-usd",
      currencyId: "usd",
      currencyTitle: "USD",
      currencySymbol: "$",
      amount: "5",
      editable: true,
    },
  ];
  data.relations!.currencyOptions.push({
    id: "eur",
    title: "EUR",
    symbol: "€",
  });
  mockRead.mockReturnValue({ data });
  const { rerender } = await renderEditor();
  const remove = screen.getByRole("button", { name: "Remove price · USD" });
  remove.focus();
  fireEvent.click(remove);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  const undo = screen.getByRole("button", { name: "Undo removal · USD" });
  expect(undo).toHaveFocus();
  fireEvent.click(undo);
  expect(screen.getByRole("textbox", { name: "Price · USD" })).toHaveValue("5");
  expect(mockUpdate).not.toHaveBeenCalled();

  fireEvent.change(screen.getByRole("textbox", { name: "Price · RUB" }), {
    target: { value: "600" },
  });
  const latest = {
    ...data,
    offers: [
      {
        ...data.offers[0],
        prices: [
          data.offers[0].prices[0],
          { ...data.offers[0].prices[1], amount: "7" },
        ],
      },
    ],
  };
  mockRead.mockReturnValue({ data: latest });
  rerender(cloneElement(editor));
  expect(screen.getByRole("textbox", { name: "Price · USD" })).toHaveValue("5");
  fireEvent.click(screen.getByRole("button", { name: "Remove price · USD" }));
  expect(
    screen.getByRole("button", { name: "Undo removal · USD" }),
  ).toBeVisible();
  expect(mockUpdate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Add another currency" }));
  const save = screen.getByRole("button", { name: "Save changes" });
  expect(save).toBeDisabled();
  const newCurrency = screen.getAllByRole("combobox", { name: "Currency" })[1];
  fireEvent.change(newCurrency, { target: { value: "eur" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Price · EUR" }), {
    target: { value: "12" },
  });
  fireEvent.click(save);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        language: "en",
        offer: {
          id: "offer-a",
          prices: [
            {
              attributeId: "price-rub",
              currencyId: "rub",
              expectedAmount: "500",
              amount: "600",
            },
          ],
          newPrices: [{ currencyId: "eur", amount: "12" }],
          removedPrices: [
            {
              attributeId: "price-usd",
              currencyId: "usd",
              expectedAmount: "5",
            },
          ],
        },
      },
    },
    expect.any(Object),
  );
});

it("replaces the original currency and retains the changed amount on the same row", async () => {
  const data = detail();
  data.offers[0].prices = [
    {
      attributeId: "price-rub",
      currencyId: "rub",
      currencyTitle: "RUB",
      currencySymbol: "₽",
      amount: "500",
      editable: true,
    },
  ];
  data.relations!.currencyOptions.push({
    id: "eur",
    title: "EUR",
    symbol: "€",
  });
  mockRead.mockReturnValue({ data });
  await renderEditor();

  fireEvent.change(screen.getByRole("textbox", { name: "Price · RUB" }), {
    target: { value: "600,50" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Currency" }), {
    target: { value: "eur" },
  });
  expect(screen.getByRole("textbox", { name: "Price · EUR" })).toHaveValue(
    "600,50",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        language: "en",
        offer: {
          id: "offer-a",
          prices: [],
          newPrices: [{ currencyId: "eur", amount: "600.50" }],
          removedPrices: [
            {
              attributeId: "price-rub",
              currencyId: "rub",
              expectedAmount: "500",
            },
          ],
        },
      },
    },
    expect.any(Object),
  );
});

it("hides legacy currency identifiers and keeps a formula offer's zero price in its work currency", async () => {
  const data = detail();
  const currencyId = "f9c02c39-fe79-4df8-9d9d-a78360ee43f2";
  data.offers[0].billingMode = "formula";
  data.offers[0].workCurrencyId = currencyId;
  data.offers[0].prices = [
    {
      attributeId: "legacy-price",
      currencyId,
      currencyTitle: currencyId,
      currencySymbol: "",
      amount: "0",
      editable: true,
    },
  ];
  mockRead.mockReturnValue({ data });
  await renderEditor(cloneElement(editor, { language: "ru" }));

  const offer = screen.getByRole("region", { name: "Предложение магазина" });
  expect(offer).not.toHaveTextContent(currencyId);
  expect(
    within(offer).getByRole("button", { name: "Формула расчёта цены" }),
  ).toBeVisible();
  expect(within(offer).queryByRole("combobox", { name: "Валюта" })).toBeNull();
  fireEvent.change(
    within(offer).getByRole("textbox", { name: "Цена · Валюта неизвестна" }),
    {
      target: { value: "10" },
    },
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Для тарифа по формуле нужна цена 0",
  );
  expect(
    screen.getByRole("button", { name: "Сохранить изменения" }),
  ).toBeDisabled();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("lets managers change fixed prices paid in their own wallet currency", async () => {
  const data = detail();
  data.offers[0].prices = [
    {
      attributeId: "credits-price",
      currencyId: "wallet",
      currencyTitle: "Credits",
      currencySymbol: "",
      amount: "8",
      editable: true,
    },
  ];
  mockRead.mockReturnValue({ data });
  await renderEditor();
  fireEvent.change(screen.getByRole("textbox", { name: "Price · Credits" }), {
    target: { value: "9" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        offer: {
          id: "offer-a",
          prices: [
            {
              attributeId: "credits-price",
              currencyId: "wallet",
              expectedAmount: "8",
              amount: "9",
            },
          ],
        },
      }),
    }),
    expect.any(Object),
  );
});

it("retains changed translations when a conflict requires a fresh revision", async () => {
  const initial = detail();
  const latest = {
    ...initial,
    product: {
      ...initial.product,
      title: { ru: "Обложка", en: "Another operator's title" },
      shortDescription: { en: "Updated description" },
      updatedAt: "2026-11-03T00:00:00Z",
    },
  };
  const refetch = jest
    .fn()
    .mockResolvedValue({ isSuccess: true, data: latest });
  mockRead.mockReturnValue({ data: initial, refetch });
  const { rerender } = await renderEditor();
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "My English title" },
  });
  mockMutationState = { isError: true, error: { status: 409 } };
  rerender(cloneElement(editor));
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Reload current data" }));
  await waitFor(() => expect(mockReset).toHaveBeenCalled());
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
    "My English title",
  );
  expect(
    screen.getByRole("textbox", { name: "Short description" }),
  ).toHaveValue("Updated description");
  mockMutationState = {};
  mockRead.mockReturnValue({ data: latest, refetch });
  rerender(cloneElement(editor));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenLastCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        translations: {
          expectedUpdatedAt: latest.product.updatedAt,
          entries: { en: { title: "My English title" } },
        },
      },
    },
    expect.any(Object),
  );
});

it("releases the product revision after reverting the last translation while keeping the offer draft", async () => {
  const initial = detail();
  initial.offers[0].prices = [
    {
      attributeId: "price-rub",
      currencyId: "rub",
      currencyTitle: "RUB",
      currencySymbol: "₽",
      amount: "500",
      editable: true,
    },
  ];
  mockRead.mockReturnValue({ data: initial });
  const { rerender } = await renderEditor();
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "My draft title" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Price · RUB" }), {
    target: { value: "550" },
  });

  const latest = {
    ...initial,
    product: {
      ...initial.product,
      title: { ...initial.product.title, en: "Latest product title" },
      updatedAt: "2026-11-03T00:00:00Z",
    },
  };
  mockRead.mockReturnValue({ data: latest });
  rerender(cloneElement(editor));
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "" },
  });
  expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
    "Latest product title",
  );
  expect(screen.getByRole("textbox", { name: "Price · RUB" })).toHaveValue(
    "550",
  );

  fireEvent.change(screen.getByRole("textbox", { name: "Short description" }), {
    target: { value: "New summary" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        translations: {
          expectedUpdatedAt: latest.product.updatedAt,
          entries: { en: { shortDescription: "New summary" } },
        },
        offer: expect.objectContaining({
          id: "offer-a",
          prices: [expect.objectContaining({ amount: "550" })],
        }),
      }),
    }),
    expect.any(Object),
  );
});

it.each(["relinked", "removed"])(
  "preserves an edited amount when its saved price was %s during a conflict",
  async (operation) => {
    const initial = detail();
    const original = {
      attributeId: "price-rub",
      currencyId: "rub",
      currencyTitle: "RUB",
      currencySymbol: "₽",
      amount: "500",
      editable: true,
    };
    initial.offers[0].prices = [original];
    const latest = {
      ...initial,
      offers: [
        {
          ...initial.offers[0],
          prices:
            operation === "relinked"
              ? [{ ...original, attributeId: "price-copy", amount: "510" }]
              : [],
        },
      ],
    };
    const refetch = jest
      .fn()
      .mockResolvedValue({ isSuccess: true, data: latest });
    mockRead.mockReturnValue({ data: initial, refetch });
    const { rerender } = await renderEditor();
    fireEvent.change(screen.getByRole("textbox", { name: "Price · RUB" }), {
      target: { value: "550" },
    });
    mockMutationState = { isError: true, error: { status: 409 } };
    rerender(cloneElement(editor));
    fireEvent.click(
      screen.getByRole("button", { name: "Reload current data" }),
    );
    await waitFor(() => expect(mockReset).toHaveBeenCalled());
    mockMutationState = {};
    mockRead.mockReturnValue({ data: latest, refetch });
    rerender(cloneElement(editor));
    expect(screen.getByRole("textbox", { name: "Price · RUB" })).toHaveValue(
      "550",
    );
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    const changes =
      operation === "relinked"
        ? {
            prices: [
              {
                attributeId: "price-copy",
                currencyId: "rub",
                expectedAmount: "510",
                amount: "550",
              },
            ],
          }
        : { prices: [], newPrices: [{ currencyId: "rub", amount: "550" }] };
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          language: "en",
          offer: { id: "offer-a", ...changes },
        },
      }),
      expect.any(Object),
    );
  },
);

it("shows a title error only while clearing the last nonempty locale", async () => {
  await renderEditor(cloneElement(editor, { language: "ru" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить изменения" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Укажите название хотя бы на одном языке",
  );
  expect(screen.getByRole("textbox", { name: "Название" })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.getByRole("textbox", { name: "Название" })).toHaveFocus();
  expect(mockUpdate).not.toHaveBeenCalled();

  chooseTab("Английский");
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), {
    target: { value: "Cover" },
  });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить изменения" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    {
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        translations: {
          expectedUpdatedAt: "2026-11-01T00:00:00Z",
          entries: { ru: { title: "" }, en: { title: "Cover" } },
        },
      },
    },
    expect.any(Object),
  );
});

it("lets an older unnamed product save a change to its description", async () => {
  const data = detail();
  data.product.title = {};
  mockRead.mockReturnValue({ data });
  await renderEditor();
  const formatted = await editDescription("Updated description");
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(mockUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        translations: {
          expectedUpdatedAt: "2026-11-01T00:00:00Z",
          entries: { en: { description: formatted } },
        },
      },
    }),
    expect.any(Object),
  );
});

it("moves a saved photo by dropping it on another photo", async () => {
  await renderEditor();
  chooseTab("Relations");
  const source = screen.getByText("Alternate photo").closest("li")!;
  const target = screen.getByText("Cover photo").closest("li")!;
  const values = new Map<string, string>();
  const dataTransfer = {
    setData: (type: string, id: string) => values.set(type, id),
    getData: (type: string) => values.get(type) || "",
  };
  fireEvent.dragStart(source, { dataTransfer });
  fireEvent.drop(target, { dataTransfer });
  await waitFor(() =>
    expect(mockUpdateRelation).toHaveBeenCalledWith({
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        relation: { kind: "move-image", id: "image-2", targetId: "image-1" },
      },
    }),
  );
});

it("retains only unsaved photos after an interrupted multiple upload", async () => {
  mockUpload
    .mockResolvedValueOnce(detail())
    .mockRejectedValueOnce(new Error("failed"))
    .mockResolvedValue(detail());
  await renderEditor();
  chooseTab("Relations");
  const first = new File(["a"], "first.png", { type: "image/png" });
  const second = new File(["b"], "second.png", { type: "image/png" });
  fireEvent.drop(screen.getByLabelText("Add photos").parentElement!, {
    dataTransfer: { files: [first, second] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save photos" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not upload the image.",
    ),
  );
  expect(screen.queryByText("first.png")).toBeNull();
  expect(screen.getByText("second.png")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Save photos" }));
  await waitFor(() => expect(screen.queryByText("second.png")).toBeNull());
  expect(mockUpload.mock.calls.map(([item]) => item.file.name)).toEqual([
    "first.png",
    "second.png",
    "second.png",
  ]);
});

it("opens one formula editor from the offer and saves the formula for that store's product", async () => {
  const data = detail();
  data.offers[0].billingMode = "formula";
  const expression = "provider_usd * 2";
  data.offers[0].priceFormula = { expression, editable: true };
  mockRead.mockReturnValue({ data });
  mockCatalog.mockReturnValue({
    data: {
      offers: [],
      currencies: [],
      attributes: [
        {
          key: "work_markup_percent",
          field: "number",
          number: "180",
          owner: { type: "store", id: "store" },
        },
      ],
    },
  });
  await renderEditor(cloneElement(editor, { language: "ru" }));
  expect(mockCatalog).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Формула расчёта цены" }));
  const field = screen.getByRole("textbox", { name: "Формула расчёта цены" });
  expect(field).toHaveValue(expression);
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(screen.queryByRole("button", { name: "Сохранить тариф" })).toBeNull();
  const help = screen.getByRole("button", { name: "Параметры формулы" });
  fireEvent.click(help);
  expect(screen.getByText("180%")).toBeVisible();
  expect(screen.getByText("Наценка магазина")).toBeVisible();
  fireEvent.click(help);
  const updated = "provider_usd * (1 + work_markup_percent / 100)";
  fireEvent.change(field, { target: { value: updated } });
  chooseTab("Карточка и цены");
  chooseTab("Тариф");
  expect(field).toHaveValue(updated);
  fireEvent.click(screen.getByRole("button", { name: "Сохранить формулу" }));
  await screen.findByText("Формула сохранена.");
  expect(mockUpdateRelation).toHaveBeenCalledWith({
    id: "seller",
    ecommerceModuleStoreId: "store",
    ecommerceModuleProductId: "product",
    data: {
      priceFormula: {
        offerId: "offer-a",
        expected: expression,
        expression: updated,
      },
    },
  });
  expect(mockUpdate).not.toHaveBeenCalled();
});

it.each(["unit_price * quantity", null])(
  "saves a formula that starts at %s using the exact saved value as its expected expression",
  async (expected) => {
    const data = detail();
    data.offers[0].priceFormula = { expression: expected, editable: true };
    mockRead.mockReturnValue({ data });
    await renderEditor();
    if (expected === null) {
      expect(
        screen.getByText(
          "The product total is the unit price multiplied by the quantity.",
        ),
      ).toBeVisible();
    }
    chooseTab("Pricing formula");

    const field = screen.getByRole("textbox", { name: "Price formula" });
    const save = screen.getByRole("button", { name: "Save formula" });
    const expression = "unit_price * quantity";
    expect(field).toHaveValue(expected ?? "");
    if (expected === null) {
      expect(save).toBeDisabled();
      fireEvent.change(field, { target: { value: expression } });
    }
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await screen.findByText("Formula saved.");
    expect(mockUpdateRelation).toHaveBeenCalledWith({
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: { priceFormula: { offerId: "offer-a", expected, expression } },
    });
  },
);

it("shows a read-only offer formula when the seller has view access", async () => {
  const data = detail();
  data.canEditProduct = false;
  data.offers[0].priceFormula = {
    expression: "unit_price * quantity",
    editable: false,
  };
  mockRead.mockReturnValue({ data });
  await renderEditor();
  chooseTab("Pricing formula");

  const field = screen.getByRole("textbox", { name: "Price formula" });
  expect(field).toBeDisabled();
  expect(field).toHaveValue("unit_price * quantity");
  expect(screen.queryByRole("button", { name: "Save formula" })).toBeNull();
});

it("keeps the draft and blocks a save when a background read changes its starting formula", async () => {
  const { rerender } = await renderEditor();
  chooseTab("Pricing formula");
  const field = screen.getByRole("textbox", { name: "Price formula" });
  fireEvent.change(field, { target: { value: "unit_price * quantity * 3" } });
  const data = detail();
  data.offers[0].priceFormula = {
    expression: "unit_price * quantity * 2",
    editable: true,
  };
  mockRead.mockReturnValue({ data });
  rerender(cloneElement(editor));

  expect(field).toHaveValue("unit_price * quantity * 3");
  expect(screen.getByRole("button", { name: "Save formula" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "The saved formula changed.",
  );
  expect(mockUpdateRelation).not.toHaveBeenCalled();
});

it("saves a fixed result price for the selected service without a reserve", async () => {
  const service = detail();
  service.product.kind = "service";
  mockRead.mockReturnValue({ data: service });
  const offer = {
    ...service.offers[0],
    storeId: "store",
    productId: "product",
    settings: { receiptMethod: "electronic" },
  };
  mockCatalog.mockReturnValue({
    data: {
      offers: [offer],
      ownedProductIds: ["product"],
      currencies: [{ id: "rub", slug: "rub", title: "Rubles" }],
      attributes: [],
    },
    refetch: jest.fn(),
  });
  await renderEditor();
  chooseTab("Pricing formula");
  fireEvent.change(screen.getByLabelText("When the customer pays"), {
    target: { value: "fixed-result" },
  });
  fireEvent.change(screen.getByLabelText("Price currency"), {
    target: { value: "rub" },
  });
  fireEvent.change(screen.getByLabelText("Fixed result price"), {
    target: { value: "120.50" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save payment terms" }));
  await waitFor(() =>
    expect(mockUpdateRelation).toHaveBeenCalledWith({
      id: "seller",
      ecommerceModuleStoreId: "store",
      ecommerceModuleProductId: "product",
      data: {
        offer: {
          id: offer.id,
          workPayment: { expectedMode: null, mode: "fixed-result" },
          newPrices: [{ currencyId: "rub", amount: "120.50" }],
        },
      },
    }),
  );
});

import type { ProductOverviewDefaultProps } from "./interface";
import { defaultProductCardProps } from "../card/Component";

const mug =
  "/module-assets/images/singlepage/generated/living-focus/stoneware-mug-square.webp";
const glaze =
  "/module-assets/images/singlepage/generated/living-focus/stoneware-mug-detail.webp";
const studio =
  "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-work-in-motion-square.png";
const meeting =
  "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-business-conversation-square.png";
const billing =
  "/module-assets/images/singlepage/generated/framework-acquisition-v2/billing.png";

export const defaultProductOverviewDefaultProps: ProductOverviewDefaultProps = {
  product: {
    id: "product-stoneware",
    slug: "stoneware-mug",
    title: "Moss stoneware mug",
    category: "Tableware",
    categoryId: "category-kitchen",
    categoryPlacementId: "category-mug",
    image: mug,
    subtitle: "Handmade stoneware",
    shortDescription:
      "A rounded handle, a fine speckled glaze and room for 320 ml of your morning coffee. Each mug is thrown and finished by hand.",
    techStack: [],
    priceLabel: "$38",
    attributes: [
      {
        id: "finish",
        placementId: "product-attr-finish",
        keyId: "key-finish",
        keyPlacementId: "key-attr-finish",
        label: "Finish",
        value: "Satin moss glaze",
      },
      {
        id: "capacity",
        placementId: "product-attr-capacity",
        keyId: "key-capacity",
        keyPlacementId: "key-attr-capacity",
        label: "Capacity",
        value: "320 ml",
      },
      {
        id: "material",
        placementId: "product-attr-material",
        keyId: "key-material",
        keyPlacementId: "key-attr-material",
        label: "Material",
        value: "High-fired stoneware",
      },
      {
        id: "dimensions",
        placementId: "product-attr-dimensions",
        keyId: "key-dimensions",
        keyPlacementId: "key-attr-dimensions",
        label: "Diameter × height",
        value: "9 × 8 cm",
      },
      {
        id: "weight",
        placementId: "product-attr-weight",
        keyId: "key-weight",
        keyPlacementId: "key-attr-weight",
        label: "Weight",
        value: "280 g",
      },
      {
        id: "care",
        placementId: "product-attr-care",
        keyId: "key-care",
        keyPlacementId: "key-attr-care",
        label: "Dishwasher safe",
        value: "Yes",
      },
    ],
    offers: [
      {
        id: "offer-pottery",
        storeId: "shop-pottery",
        storeName: "Clay Studio",
        sku: "MS-320",
        availableQuantity: 12,
        fulfillmentSummary: "Ships in 2–3 days",
        prices: [
          {
            id: "usd",
            code: "USD",
            symbol: "$",
            amount: 38,
            compareAtAmount: 46,
          },
          {
            id: "eur",
            code: "EUR",
            symbol: "€",
            amount: 34,
            compareAtAmount: 42,
          },
        ],
      },
      {
        id: "offer-home",
        storeId: "shop-home",
        storeName: "Field House",
        sku: "FH-320",
        availableQuantity: 3,
        fulfillmentSummary: "Pick up today",
        prices: [
          { id: "usd", code: "USD", symbol: "$", amount: 40 },
          { id: "eur", code: "EUR", symbol: "€", amount: 36 },
        ],
      },
    ],
    options: [
      {
        id: "packaging",
        label: "Packaging",
        values: [
          { id: "paper", label: "Recycled paper" },
          {
            id: "box",
            label: "Gift box",
            priceAdjustments: { usd: 5, eur: 4 },
          },
        ],
      },
    ],
    paymentMethods: defaultProductCardProps.paymentMethods,
  },
  gallery: [
    {
      id: "file-mug",
      placementId: "media-mug",
      src: mug,
      alt: "Moss green stoneware mug with a loop handle",
    },
    {
      id: "file-glaze",
      placementId: "media-glaze",
      src: glaze,
      alt: "Close view of the speckled glaze and unglazed foot",
    },
  ],
  widgets: [
    {
      id: "placement-mug-process",
      widget: {
        variant: "content-feature-split",
        recordId: "widget-mug-process",
        eyebrow: "From the studio",
        title: "A glaze that changes in the kiln",
        description:
          "Glaze pools in the grooves left by the potter’s fingers. The rim fires a pale honey colour and the sides vary from olive to deep pine.",
        media: {
          src: glaze,
          alt: "Green glaze fading to cream at the lip of the mug",
        },
        mediaPosition: "left",
      },
    },
    {
      id: "placement-mug-care",
      widget: {
        variant: "content-rich",
        recordId: "widget-mug-care",
        content:
          "<h2>Caring for your mug</h2><p>The glaze is food-safe and dishwasher-safe. Let the mug warm to room temperature before pouring in boiling water.</p>",
      },
    },
  ],
};

export const serviceOverview: ProductOverviewDefaultProps = {
  product: {
    ...defaultProductCardProps,
    categoryId: "category-service",
    categoryPlacementId: "category-website",
    offers: [
      {
        id: "offer-studio",
        storeId: "shop-design",
        storeName: "Design Studio",
        sku: "WEB-08",
        fulfillmentSummary: "Ready in 15–20 business days",
        prices: defaultProductCardProps.prices!,
      },
    ],
    quantityLabel: "Projects",
    priceNote: undefined,
  },
  gallery: [
    {
      id: "file-brief",
      placementId: "media-brief",
      src: meeting,
      alt: "Reviewing the project brief with a designer",
    },
    {
      id: "file-work",
      placementId: "media-work",
      src: studio,
      alt: "Website development in progress",
    },
  ],
  widgets: [
    {
      id: "placement-design",
      widget: {
        variant: "content-feature-split",
        recordId: "widget-design",
        eyebrow: "Working together",
        title: "Start with a working prototype",
        description:
          "Bring your content and brand files to a kickoff call. Review a clickable prototype on your phone before the team builds the remaining pages.",
        media: { src: studio, alt: "Project team at work" },
        mediaPosition: "left",
      },
    },
    {
      id: "placement-launch",
      widget: {
        variant: "content-rich",
        recordId: "widget-launch",
        content:
          "<h2>After launch</h2><p>You receive the source code, access to the editor and a recorded walkthrough. Your team can change images and copy without a developer.</p>",
      },
    },
  ],
};

export const depositOverview: ProductOverviewDefaultProps = {
  product: {
    id: "product-bank-deposit",
    slug: "wallet-rub-deposit",
    title: "Top up your RUB wallet",
    image: billing,
    category: "Wallet",
    categoryId: "category-payments",
    categoryPlacementId: "category-deposit",
    priceLabel: "RUB",
    subtitle: "Bank card",
    shortDescription:
      "Choose a wallet and enter the amount you want to add. Check the total before paying by card.",
    techStack: [],
    attributes: [
      {
        id: "currency",
        placementId: "product-attr-currency",
        keyId: "key-currency",
        keyPlacementId: "key-attr-currency",
        label: "Currency",
        value: "RUB",
      },
      {
        id: "method",
        placementId: "product-attr-method",
        keyId: "key-method",
        keyPlacementId: "key-attr-method",
        label: "Payment method",
        value: "Bank card",
      },
      {
        id: "destination",
        placementId: "product-attr-destination",
        keyId: "key-destination",
        keyPlacementId: "key-attr-destination",
        label: "Destination",
        value: "Your bank wallet",
      },
    ],
  },
  gallery: [
    {
      id: "file-bank",
      placementId: "media-bank",
      src: billing,
      alt: "Wallet and bank card",
    },
  ],
  widgets: [
    {
      id: "placement-deposit",
      widget: {
        variant: "content-rich",
        recordId: "widget-deposit",
        content:
          "<h2>When will my balance change?</h2><p>The full amount appears in the selected wallet once the bank confirms the payment. You can check the transfer in Transactions.</p>",
      },
    },
  ],
};

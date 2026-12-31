import type { ProductCardProps } from "../card/interface";
export const variant = "overview-purchase";

export interface ProductOverviewPurchaseProps {
  variant?: "overview-purchase";
  catalogOffer?: { language: "ru" | "en" } & (
    | { kind: "metered"; store: string }
    | { kind: "deposit"; href: string }
    | { kind: "unavailable" }
  );
  id: string;
  slug: string;
  image: string;
  title: string;
  priceLabel: string;
  price: number;
  priceNote: string;
  deliverables: string[];
  techStack: string[];
  card?: Partial<ProductCardProps>;
  onAddToCart?: (
    item: {
      id: string;
      slug: string;
      title: string;
      priceLabel: string;
      price: number;
      image: string;
    },
    quantity: number,
  ) => void;
  blockId?: string;
  importedBlockId?: string;
}

type IVariantInputs = NonNullable<Partial<ProductOverviewPurchaseProps>>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "overview-purchase";
  catalogOffer?: { language: "ru" | "en" } & (
    | { kind: "metered"; store: string }
    | { kind: "deposit"; href: string }
    | { kind: "unavailable" }
  );
}

export interface IComponentPropsExtended extends IComponentProps {}

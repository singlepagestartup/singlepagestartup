export interface IPublicationProduct {
  id: string;
  title: string;
  price: string;
  type: string;
  description?: string;
}
export const variant = "subject-me-blog-module-publication-products" as const;
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
  author?: string;
  items?: IPublicationProduct[];
  onCreate?: (product: IPublicationProduct) => void;
  onBack?: () => void;
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}

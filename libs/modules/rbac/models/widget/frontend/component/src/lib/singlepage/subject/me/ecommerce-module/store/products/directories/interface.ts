import type { IModel } from "@sps/rbac/models/widget/sdk/model";
import type {
  IComponentProps as IParent,
  IComponentPropsExtended as IParentExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const directories = {
  "subject-me-ecommerce-module-store-product-categories": "categories",
  "subject-me-ecommerce-module-store-product-attribute-keys": "attribute-keys",
  "subject-me-ecommerce-module-store-product-attributes": "attributes",
} as const;

type DirectoryVariant = keyof typeof directories;

export const directoryVariants = new Map(
  Object.entries(directories).map(([variant, kind]) => [kind, variant]),
);

export const directoryModels = {
  categories: "category",
  "attribute-keys": "attribute-key",
  attributes: "attribute",
} as const;

interface IDirectoryProps<V extends DirectoryVariant> extends IParent<
  IModel,
  V
> {
  ecommerceModuleStoreSlug: string;
}

export type IComponentProps = {
  [Variant in DirectoryVariant]: IDirectoryProps<Variant>;
}[DirectoryVariant];

export type IComponentPropsExtended = IParentExtended<
  IModel,
  DirectoryVariant,
  IComponentProps
>;

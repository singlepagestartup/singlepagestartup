import type { ReactNode } from "react";
import type {
  IModel,
  IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import type {
  IComponentProps as IParentProps,
  IComponentPropsExtended as IParentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "content-protected-rich" as const;

export interface IComponentProps extends IParentProps<IModel, typeof variant> {
  language: string;
  material?: IPublicationMaterial;
  media?: IPublicationSectionProps["media"];
}

export interface IComponentPropsExtended extends IParentPropsExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export interface IPublicationSectionProps {
  language: string;
  title?: string;
  subtitle?: string;
  description?: string;
  material?: IPublicationMaterial | null;
  /** Only the caller can authorize a file and supply its rendered view. */
  media?: Readonly<Record<string, ReactNode>>;
  preview?: boolean;
  id?: string;
  className?: string;
}

export interface IMaterialViewProps extends Pick<
  IPublicationSectionProps,
  "language" | "media" | "preview"
> {
  material: IPublicationMaterial;
}

import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";
import type {
  IModel,
  IWidgetMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import type {
  IComponentProps as IParentProps,
  IComponentPropsExtended as IParentPropsExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "content-protected-rich" as const;

interface IRecordProps extends IParentProps<IModel, typeof variant> {
  language: string;
  material?: IWidgetMaterial;
  media?: IWidgetSectionProps["media"];
}

interface IDraftProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  dataSource: "draft";
  draft: {
    title: Partial<Record<string, string>>;
    subtitle?: Partial<Record<string, string>>;
    description: Partial<Record<string, string>>;
    material?: IWidgetMaterial | null;
  };
  media?: IWidgetSectionProps["media"];
}

export type IComponentProps = IRecordProps | IDraftProps;
export type IComponentPropsExtended =
  IParentPropsExtended<IModel, typeof variant, IRecordProps> | IDraftProps;

export interface IWidgetSectionProps {
  language: string;
  title?: string;
  subtitle?: string;
  description?: string;
  material?: IWidgetMaterial | null;
  /** Only the caller can authorize a file and supply its rendered view. */
  media?: Readonly<Record<string, ReactNode>>;
  preview?: boolean;
  id?: string;
  className?: string;
}

export interface IMaterialViewProps extends Pick<
  IWidgetSectionProps,
  "language" | "media" | "preview" | "subtitle"
> {
  material: IWidgetMaterial;
}

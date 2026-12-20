import type { ComponentType } from "react";

export interface IComponentProps {
  className?: string;
  module: string;
  language: string;
  isServer: boolean;
  name: string;
  models: {
    name: string;
    Comp: ComponentType<any>;
    componentProps?: Record<string, unknown>;
  }[];
}

export interface IClientComponentProps extends Pick<
  IComponentProps,
  "language" | "module" | "models"
> {}

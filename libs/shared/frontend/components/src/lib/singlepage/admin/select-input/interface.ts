import type { ComponentType, ReactNode } from "react";
import type { factory } from "@sps/shared-frontend-client-api";
import { ISpsComponentBase } from "@sps/ui-adapter";
import { IFindProps } from "@sps/shared-frontend-api";
import { UseFormReturn } from "react-hook-form";

export interface IComponentProps<
  M extends { id?: string },
  V,
> extends ISpsComponentBase {
  variant: V;
  apiProps?: {
    params?: IFindProps["params"];
    options?: IFindProps["options"];
  };
  className?: string;
  formFieldName: string;
  form: UseFormReturn<any>;
  renderField?: keyof M;
  limit?: number;
  searchField?: string;
  searchById?: boolean;
  searchDebounceMs?: number;
}

export type IComponentPropsExtended<
  M extends { id?: string },
  V,
  IComponentProps,
> = IComponentProps & {
  data: M[];
  searchValue?: string;
  onSearchValueChange?: (value: string) => void;
  isSearching?: boolean;
};

interface ISelectPresentationProps<M> {
  label?: string;
  module: string;
  name: string;
  type?: "model" | "relation";
  renderFunction?: (entity: M) => any;
}

export type ISelectRenderProps<
  M extends { id?: string },
  V,
> = IComponentPropsExtended<M, V, IComponentProps<M, V>> &
  ISelectPresentationProps<M>;

export type ISelectReaderProps<M extends { id?: string }, V> = IComponentProps<
  M,
  V
> &
  Partial<ISelectPresentationProps<M>> & {
    api: ReturnType<typeof factory<M>>;
    Skeleton?: ReactNode;
    Component: ComponentType<
      IComponentPropsExtended<M, V, IComponentProps<M, V>>
    >;
  };

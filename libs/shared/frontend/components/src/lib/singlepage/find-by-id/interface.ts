import type { Dispatch, ReactNode, SetStateAction } from "react";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export interface IResult<M> {
  data: M | undefined;
}

export interface IServerReaderProps<M> extends ISpsComponentBase {
  id: string;
  children?: (result: IResult<M>) => ReactNode;
}

export interface IClientReaderProps<M> extends IServerReaderProps<M> {
  set?: Dispatch<SetStateAction<M | undefined>>;
}

export interface IComponentProps<M, V> extends IClientReaderProps<M> {
  variant: V;
}

export interface IComponentPropsExtended<M, V>
  extends IComponentProps<M, V>, IResult<M> {}

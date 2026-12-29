import {
  type IStoreScope,
  storeCurrenciesPath,
  type IStoreCurrency,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";
export interface IProps extends IRequest, IStoreScope {}
export type IResult = IStoreCurrency[];
export function action(props: IProps): Promise<IResult> {
  return request<IResult>(storeCurrenciesPath(props), props, "GET");
}

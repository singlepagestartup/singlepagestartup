import { readOrderAggregate, type IOrderAggregateRequest } from "./utils";

export interface IProps extends IOrderAggregateRequest {}
export type IResult = number;

export function action(props: IProps): Promise<IResult> {
  return readOrderAggregate<IResult>("quantity", props);
}

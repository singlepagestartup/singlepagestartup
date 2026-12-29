import {
  storeCreateEmployeePath,
  storeCreateEmployeeSchema,
  type IStoreCreateEmployeeInput,
  type IStoreCreateEmployeeResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreCreateEmployeeInput;
}

export type IResult = IStoreCreateEmployeeResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeCreateEmployeeSchema
    .omit({ storeId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeCreateEmployeePath(props.id, props.data),
    props,
    "POST",
    body,
  );
}

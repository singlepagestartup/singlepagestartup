import {
  storeCreateEmployeeThreadPath,
  storeCreateEmployeeThreadSchema,
  type IStoreCreateEmployeeThreadInput,
  type IStoreCreateEmployeeThreadResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreCreateEmployeeThreadInput;
}

export type IResult = IStoreCreateEmployeeThreadResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeCreateEmployeeThreadSchema
    .omit({ storeId: true, subjectId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeCreateEmployeeThreadPath(props.id, props.data),
    props,
    "POST",
    body,
  );
}

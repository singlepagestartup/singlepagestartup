import {
  storeSetEmployeeWorkWalletPath,
  storeSetEmployeeWorkWalletSchema,
  type IStoreSetEmployeeWorkWalletInput,
  type IStoreSetEmployeeWorkWalletResult,
} from "@sps/rbac/models/subject/sdk/model";
import { type IRequest, request } from "../../../../utils";

export interface IProps extends IRequest {
  params?: undefined;
  data: IStoreSetEmployeeWorkWalletInput;
}

export type IResult = IStoreSetEmployeeWorkWalletResult;

export function action(props: IProps): Promise<IResult> {
  const body = storeSetEmployeeWorkWalletSchema
    .omit({ storeId: true, subjectId: true })
    .strip()
    .parse(props.data);
  return request<IResult>(
    storeSetEmployeeWorkWalletPath(props.id, props.data),
    props,
    "PATCH",
    body,
  );
}

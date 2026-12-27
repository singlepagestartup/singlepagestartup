import { route } from "@sps/rbac/models/subject/sdk/model";
import { privateRequest, type IRequest } from "./private-request";

export interface IProps extends IRequest {
  data: { route: string; id: string };
}

export interface IResult {
  id: string;
}

export function action(props: IProps) {
  return privateRequest<IResult>(
    route + "/permissions",
    props,
    "POST",
    props.data,
  );
}

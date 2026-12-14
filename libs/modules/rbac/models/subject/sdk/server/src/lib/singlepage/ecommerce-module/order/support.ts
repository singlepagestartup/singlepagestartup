import {
  serverHost,
  route,
  type ISubjectCustomerOrderDetails,
} from "@sps/rbac/models/subject/sdk/model";
import { type NextRequestOptions, responsePipe } from "@sps/shared-utils";

export interface IProps {
  id: string;
  orderId: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export type IResult = NonNullable<ISubjectCustomerOrderDetails["discussion"]>;

export async function action({
  id,
  orderId,
  host = serverHost,
  options,
}: IProps): Promise<IResult> {
  const res = await fetch(
    `${host}${route}/${encodeURIComponent(id)}/ecommerce-module/orders/${encodeURIComponent(orderId)}/support`,
    { ...options, credentials: "include", method: "POST", cache: "no-store" },
  );
  const answer = await responsePipe<{ data: IResult }>({ res });
  if (!answer?.data?.chatId || !answer.data.threadId) {
    throw new Error("Order conversation unavailable");
  }
  return answer.data;
}

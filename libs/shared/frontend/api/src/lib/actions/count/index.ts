import {
  NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import type { ReadRequest } from "../find-by-id";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { privateCollectionQuery, readCollection } from "../find";

export interface IProps {
  route: string;
  host: string;
  catchErrors?: boolean;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = number | undefined;

export async function action(
  props: IProps,
  read?: ReadRequest,
): Promise<IResult> {
  const productionBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

  const noCache = productionBuild || (!read && privateCollectionQuery(props));
  const { res } = await readCollection(
    props,
    `${props.route}/count`,
    noCache,
    read,
  );
  const json = await responsePipe<{ data: IResult }>({
    res,
    catchErrors: props.catchErrors || productionBuild,
  });

  if (!json) {
    return;
  }

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}

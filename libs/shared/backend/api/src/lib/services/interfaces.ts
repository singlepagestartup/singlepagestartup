import { type QueryBuilderFilterMethods } from "../configuration";
import type {
  IArrayContainsFilter,
  IUuidEqualityFilter,
} from "../query-builder/filters";

export type QueryBuilderFilterValue =
  | string
  | Date
  | number
  | boolean
  | [number, number]
  | Array<string | Date | number | boolean>;

interface IQueryBuilderFilter {
  column: string;
  method: keyof QueryBuilderFilterMethods;
  value: QueryBuilderFilterValue;
}

interface IQueryBuilderNullFilter {
  column: string;
  method: "isNull" | "isNotNull";
  value: null;
}

export interface FindServiceProps {
  params?: {
    deleted?: "only";
    filters?: {
      and: (
        IQueryBuilderFilter | IQueryBuilderNullFilter | IArrayContainsFilter
      )[];
      or?: IUuidEqualityFilter[];
    };
    orderBy?: {
      and: {
        column: string;
        method: "asc" | "desc";
      }[];
    };
    offset?: number;
    limit?: number;
  };
}

export interface FindByIdServiceProps {
  id: string;
  params?: {
    deleted?: "only";
    populate?: any;
  };
}

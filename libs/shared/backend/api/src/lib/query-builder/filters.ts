import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import {
  Column,
  SQL,
  arrayContains,
  eq,
  getOperators,
  is,
  or,
  sql,
} from "drizzle-orm";
import {
  PgArray,
  PgTableWithColumns,
  PgText,
  PgUUID,
  PgVarchar,
} from "drizzle-orm/pg-core";

interface QueryBuilderFilterMethods extends ReturnType<typeof getOperators> {}

interface IDrizzleFilter {
  column: string;
  method: keyof QueryBuilderFilterMethods;
  value: any;
}

export interface IArrayContainsFilter {
  column: string;
  method: "arrayContains";
  value: (string | number | boolean)[];
}

export type IFilter = IDrizzleFilter | IArrayContainsFilter;

export interface IUuidEqualityFilter {
  column: string;
  method: "eq";
  value: string;
}

export interface IFilterGroups<AndFilter = IFilter> {
  and?: AndFilter[];
  or?: IUuidEqualityFilter[];
}

export interface QueryBuilderProps<T extends PgTableWithColumns<any>> {
  table: Partial<T>;
  queryFunctions: QueryBuilderFilterMethods;
  filters?: IFilterGroups;
  orColumns?: Record<string, unknown>;
}

/**
 * Comparison methods this builder compiles into a predicate. A method outside
 * the list used to match no branch and produce no predicate at all, so the
 * query answered with unfiltered rows instead of refusing the request.
 */
export const ALLOWED_FILTER_METHODS = Object.freeze([
  "eq",
  "ne",
  "not",
  "gt",
  "gte",
  "lt",
  "lte",
  "like",
  "ilike",
  "notLike",
  "notIlike",
  "inArray",
  "notInArray",
  "arrayContains",
  "isNull",
  "isNotNull",
] as const);

export type IAllowedFilterMethod = (typeof ALLOWED_FILTER_METHODS)[number];

export const MAX_FILTERS = 32;
export const MAX_JSON_KEY_LENGTH = 64;

/**
 * A plain column identifier followed by at most one json key. The key also
 * accepts "-" because the only live caller derives it from configured language
 * codes, which downstream projects extend with forms such as "en-US".
 */
const FILTER_COLUMN_PATTERN =
  /^[A-Za-z_][A-Za-z0-9_]*(->>[A-Za-z_][A-Za-z0-9_-]*)?$/;

function castToText(column: any): SQL {
  return sql`CAST(${column} AS TEXT)`;
}

/**
 * The json key is an argument of "->>", so it belongs in the parameter list
 * like any other value. Drizzle's raw-fragment escape hatch must never return
 * to this file: it would let request text decide the structure of the
 * statement again. The cast pins the "jsonb ->> text" overload, which an
 * untyped parameter would otherwise leave to Postgres to resolve.
 */
function jsonPathExpression(column: any, key: string): SQL {
  return sql`${column}->>${key}::text`;
}

function parseFilterMethod(method: unknown): IAllowedFilterMethod {
  if (!method) {
    throw new Error("Validation error. Missing 'method' in filter object");
  }

  if (
    typeof method !== "string" ||
    !ALLOWED_FILTER_METHODS.includes(method as IAllowedFilterMethod)
  ) {
    throw new Error(`Validation error. Unknown filter method '${method}'`);
  }

  return method as IAllowedFilterMethod;
}

function parseFilterColumn(column: unknown): {
  name: string;
  jsonKey?: string;
} {
  if (typeof column !== "string" || !column.trim()) {
    throw new Error("Validation error. Missing 'column' in filter object");
  }

  const trimmed = column.trim();

  if (!FILTER_COLUMN_PATTERN.test(trimmed)) {
    throw new Error(
      "Validation error. Filter column must be an identifier, optionally followed by '->>' and one json key",
    );
  }

  const [name, jsonKey] = trimmed.split("->>");

  if (jsonKey && jsonKey.length > MAX_JSON_KEY_LENGTH) {
    throw new Error(
      `Validation error. Json key is longer than ${MAX_JSON_KEY_LENGTH} characters`,
    );
  }

  return { name, jsonKey };
}

export function parseFilterGroups<AndFilter>(
  filters?: IFilterGroups<AndFilter>,
) {
  if (filters === undefined) {
    return { and: [], or: [] };
  }

  if (
    !filters ||
    typeof filters !== "object" ||
    Array.isArray(filters) ||
    Object.keys(filters).some((key) => key !== "and" && key !== "or")
  ) {
    throw new Error(
      "Validation error. Allowed filter groups are 'and' and 'or'",
    );
  }

  if (
    (filters.and !== undefined || filters.or === undefined) &&
    !Array.isArray(filters.and)
  ) {
    throw new Error("Validation error. 'filters.and' must be an array");
  }

  if (
    filters.or !== undefined &&
    (!Array.isArray(filters.or) || !filters.or.length)
  ) {
    throw new Error("Validation error. 'filters.or' must be a nonempty array");
  }

  const and = filters.and ?? [];
  const or = filters.or ?? [];
  if (and.length + or.length > MAX_FILTERS) {
    throw new Error(
      `Validation error. Too many filters, maximum is ${MAX_FILTERS}`,
    );
  }

  let uuid: string | undefined;
  const equality = or.map((filter) => {
    const { name, jsonKey } = parseFilterColumn(filter?.column);
    if (
      jsonKey ||
      filter.method !== "eq" ||
      typeof filter.value !== "string" ||
      !UUID_VALUE_REGEX.test(filter.value)
    ) {
      throw new Error(
        "Validation error. 'filters.or' requires scalar UUID equality",
      );
    }

    const value = filter.value.toLowerCase();
    if (uuid !== undefined && uuid !== value) {
      throw new Error("Validation error. 'filters.or' requires the same UUID");
    }
    uuid = value;
    return { ...filter, column: name };
  });

  return { and, or: equality };
}

export const queryBuilder = <T extends PgTableWithColumns<any>>(
  params: QueryBuilderProps<T>,
) => {
  const { table, queryFunctions, filters, orColumns = table } = params;

  if (filters === undefined) {
    return;
  }

  const groups = parseFilterGroups(filters);
  const resultQueries: (SQL<any> | undefined)[] = [];

  for (const filter of groups.and) {
    const method = parseFilterMethod(filter?.method);
    const { name, jsonKey } = parseFilterColumn(filter?.column);
    const tableColumn = table[name];

    // The table object also carries functions, such as `enableRLS` and its
    // prototype members, which a truthiness check would take for columns.
    if (!is(tableColumn, Column)) {
      throw new Error(`Validation error. Unknown column '${name}'`);
    }

    if (method === "arrayContains") {
      if (
        jsonKey ||
        !is(tableColumn, PgArray) ||
        is(tableColumn.baseColumn, PgArray)
      ) {
        throw new Error(
          "Validation error. arrayContains requires a PostgreSQL array column with scalar elements",
        );
      }

      const values: unknown = filter.value;
      if (!Array.isArray(values) || !values.length) {
        throw new Error(
          "Validation error. arrayContains requires a nonempty array of values",
        );
      }

      const isUuidArray = is(tableColumn.baseColumn, PgUUID);
      for (const value of values) {
        const valid = isUuidArray
          ? typeof value === "string" && UUID_VALUE_REGEX.test(value)
          : typeof value === "string" ||
            typeof value === "boolean" ||
            (typeof value === "number" && Number.isFinite(value));
        if (!valid) {
          throw new Error(
            isUuidArray
              ? "Validation error. arrayContains requires UUID values for a UUID array"
              : "Validation error. arrayContains requires string, number, or boolean values",
          );
        }
      }

      resultQueries.push(arrayContains(tableColumn, values));
      continue;
    }

    let filterValue: any;

    if (jsonKey) {
      filterValue = filter.value;
    } else {
      switch (tableColumn["dataType"]) {
        case "date":
          filterValue = new Date(filter.value);
          break;
        case "boolean":
          if (typeof filter.value === "boolean") {
            filterValue = filter.value;
          } else if (typeof filter.value === "string") {
            filterValue = filter.value.toLowerCase() === "true";
          } else if (typeof filter.value === "number") {
            filterValue = filter.value === 1;
          } else {
            filterValue = Boolean(filter.value);
          }
          break;
        case "json":
          try {
            filterValue = JSON.parse(filter.value);
          } catch {
            filterValue = filter.value;
          }
          break;
        default:
          filterValue = filter.value;
      }
    }

    const comparedColumn = jsonKey
      ? jsonPathExpression(tableColumn, jsonKey)
      : tableColumn;

    if (method === "notInArray" || method === "inArray") {
      const arrayFilter: string[] = [];

      if (!filterValue) {
        resultQueries.push(queryFunctions.isNull(comparedColumn) as SQL<any>);
        continue;
      }

      if (Array.isArray(filterValue)) {
        filterValue.forEach((v) => arrayFilter.push(v));
      } else if (typeof filterValue === "object") {
        Object.values(filterValue).forEach((v: any) => arrayFilter.push(v));
      }

      const column = sql`${comparedColumn}`;
      if (method === "inArray") {
        resultQueries.push(queryFunctions.inArray(column, arrayFilter));
      } else {
        resultQueries.push(queryFunctions.notInArray(column, arrayFilter));
      }
    }

    if (
      method === "eq" ||
      method === "gt" ||
      method === "lt" ||
      method === "not" ||
      method === "lte" ||
      method === "gte" ||
      method === "ne"
    ) {
      resultQueries.push(
        queryFunctions[method](comparedColumn, filterValue) as SQL<any>,
      );
    }

    if (
      method === "notIlike" ||
      method === "notLike" ||
      method === "ilike" ||
      method === "like"
    ) {
      resultQueries.push(
        queryFunctions[method](
          jsonKey ? sql`(${comparedColumn})::text` : castToText(comparedColumn),
          "%" + filterValue + "%",
        ) as SQL<any>,
      );
    }

    if (method === "isNull" || method === "isNotNull") {
      resultQueries.push(queryFunctions[method](comparedColumn) as SQL<any>);
    }
  }

  if (groups.or.length) {
    const alternatives = groups.or.map(({ column, value }) => {
      const tableColumn = table[column];
      if (!Object.hasOwn(orColumns, column) || !is(tableColumn, Column)) {
        throw new Error(`Validation error. Unknown column '${column}'`);
      }
      if (
        !is(tableColumn, PgUUID) &&
        !is(tableColumn, PgText) &&
        !is(tableColumn, PgVarchar)
      ) {
        throw new Error(
          "Validation error. 'filters.or' requires a scalar string column",
        );
      }
      return eq(tableColumn, value);
    });
    resultQueries.push(or(...alternatives));
  }

  return resultQueries;
};

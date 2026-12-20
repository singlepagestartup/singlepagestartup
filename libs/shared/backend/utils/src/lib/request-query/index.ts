import QueryString from "qs";

export function parseRequestQuery(query: Record<string, string | undefined>) {
  const params: Record<string, string> = Object.create(null);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params[key] = value;
  }
  return QueryString.parse(params);
}

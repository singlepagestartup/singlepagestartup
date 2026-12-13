import { AGENT_SEARCH_MAX_QUERY_LENGTH } from "@sps/shared-utils";
import { z } from "zod";
import { pageContentQuerySchema } from "./content";

const maxTermBytes = 512;
const encoder = new TextEncoder();

export function* pageSearchTermMatches(text: string) {
  for (const match of text
    .normalize("NFKC")
    .toLowerCase()
    .matchAll(/[\p{L}\p{N}]+/gu)) {
    const [term] = match;
    if (
      term.length <= AGENT_SEARCH_MAX_QUERY_LENGTH &&
      encoder.encode(term).length <= maxTermBytes
    ) {
      yield { term, index: match.index };
    }
  }
}

export function pageSearchTerms(text: string): string[] {
  const terms = new Set<string>();
  for (const { term } of pageSearchTermMatches(text)) {
    terms.add(term);
  }
  return [...terms];
}

export const pageSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(AGENT_SEARCH_MAX_QUERY_LENGTH),
  url: z.never().optional(),
});

export const pageContentReadQuerySchema = z.union([
  pageContentQuerySchema.extend({ q: z.never().optional() }),
  pageSearchQuerySchema,
]);

const pageSearchResultSchema = z.object({
  partial: z.boolean(),
  hits: z.array(
    z.object({
      pathname: pageContentQuerySchema.shape.url,
      title: z.string(),
      snippet: z.string(),
    }),
  ),
});

export const pageSearchResponseSchema = z.object({
  data: pageSearchResultSchema,
});

export interface IPageSearchResult extends z.infer<
  typeof pageSearchResultSchema
> {}

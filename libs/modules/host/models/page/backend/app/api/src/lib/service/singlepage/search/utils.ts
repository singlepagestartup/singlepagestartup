import { internationalization } from "@sps/shared-configuration";
import {
  pageContentQuerySchema,
  pageSearchTermMatches,
  type IPageContentBlock,
} from "@sps/host/models/page/sdk/model";
import {
  getSeoCanonicalUrl,
  isHostDocumentPath,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";

const titleLength = 120;
const snippetLength = 240;

export function localizedCandidates(segments: string[]) {
  if (!isHostDocumentPath(segments)) {
    return [];
  }

  return internationalization.languages.flatMap(({ code: language }) => {
    try {
      const url = getSeoCanonicalUrl({
        origin: NEXT_PUBLIC_HOST_SERVICE_URL,
        pathname: `/${segments.join("/")}`,
        language,
      });
      const { pathname } = new URL(url);
      if (!pageContentQuerySchema.safeParse({ url: pathname }).success) {
        return [];
      }
      return [{ pathname, language }];
    } catch {
      return [];
    }
  });
}

export function foldBlocks(blocks: IPageContentBlock[]) {
  let mainHeading = "";
  let firstHeading = "";
  const passages: string[] = [];

  function collect(items: IPageContentBlock[]) {
    for (const item of items) {
      if (item.type === "list") {
        for (const listItem of item.items) {
          collect(listItem);
        }
      } else {
        const text = (item.type === "image" ? item.alt : item.text)
          .replace(/\s+/g, " ")
          .trim();
        if (text) {
          if (item.type === "heading") {
            firstHeading ||= text;
            if (item.level === 1) {
              mainHeading ||= text;
            }
          }
          passages.push(text);
        }
      }
    }
  }

  collect(blocks);
  const titleText = mainHeading || firstHeading || passages[0];
  return {
    title: titleText?.slice(0, titleLength),
    titleText,
    passages,
  };
}

function matchingTerms(terms: string[], query: string[]) {
  return query.filter((term) => terms.includes(term)).length;
}

export function scoreDocument(
  document: { titleTerms: string[]; pathTerms: string[]; bodyTerms: string[] },
  query: string[],
) {
  return (
    matchingTerms(document.titleTerms, query) * 4 +
    matchingTerms(document.pathTerms, query) * 2 +
    matchingTerms(document.bodyTerms, query)
  );
}

export function snippetFor(
  document: { title: string; passages: string[] },
  query: string[],
) {
  let passage =
    document.passages.find((text) => text !== document.title) ??
    document.passages[0];
  let maximum = 0;
  let position = 0;
  for (const text of document.passages) {
    if (text === document.title && document.passages.length > 1) {
      continue;
    }
    const matched = new Set<string>();
    let firstMatch = 0;
    for (const { term, index } of pageSearchTermMatches(text)) {
      if (query.includes(term)) {
        if (!matched.size) {
          firstMatch = index;
        }
        matched.add(term);
      }
    }
    if (matched.size > maximum) {
      maximum = matched.size;
      passage = text;
      position = firstMatch;
    }
  }
  if (passage.length <= snippetLength) {
    return passage;
  }
  const text = passage.normalize("NFKC");
  if (text.length !== text.toLowerCase().length) {
    // Lowercasing can expand a character, so map the match back to display text.
    let displayIndex = 0;
    let searchIndex = 0;
    for (const character of text) {
      if (searchIndex >= position) {
        break;
      }
      displayIndex += character.length;
      searchIndex += character.toLowerCase().length;
    }
    position = displayIndex;
  }

  const start = Math.max(0, position - 60);
  const end = Math.min(
    text.length,
    start + snippetLength - Number(start > 0) - 1,
  );
  const firstBoundary = start > 0 ? text.indexOf(" ", start) : -1;
  const left =
    firstBoundary >= start && firstBoundary < position
      ? firstBoundary + 1
      : start;
  const lastBoundary = text.lastIndexOf(" ", end - 1);
  const right =
    end < text.length && text[end] !== " " && lastBoundary > position
      ? lastBoundary
      : end;
  return `${left > 0 ? "…" : ""}${text.slice(left, right).trim()}${right < text.length ? "…" : ""}`;
}

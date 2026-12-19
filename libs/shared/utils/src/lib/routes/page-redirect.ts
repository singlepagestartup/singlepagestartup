import { isHostDocumentPath, resolveSeoRoute } from "./seo";

interface IPageRedirectSource {
  url: string;
  variant?: string;
  metadata?: unknown;
}

export interface IPageRedirect {
  status: 301 | 308;
  destination: string;
}

function rule(page: IPageRedirectSource): IPageRedirect | undefined {
  if (page.variant !== "redirect") return;
  const { indexing } = (page.metadata ?? {}) as {
    indexing?: Record<string, unknown>;
  };
  const status = indexing?.redirectStatus;
  const destination = indexing?.redirectTo;
  if ((status === 301 || status === 308) && typeof destination === "string") {
    return { status, destination: destination.trim() };
  }
  return undefined;
}

/** Compare concrete Page paths independently of language, query and fragment. */
function documentPath(value: string, languages: string[], target = false) {
  if (
    !value.startsWith("/") ||
    value.length > 2048 ||
    value.includes("\\") ||
    /[\p{Cc}]/u.test(value)
  )
    return;
  const raw = value.split(/[?#]/, 1)[0];
  if (raw.includes("//") || (!target && raw !== value)) return;
  try {
    const parts = raw.split("/").filter(Boolean).map(decodeURIComponent);
    if (
      parts.some(
        (part) =>
          /[\p{Cc}\\/\[\]?#]/u.test(part) || part === "." || part === "..",
      )
    )
      return;
    if (target && languages.includes(parts[0])) {
      // Locale routing, including resolveSeoRoute, matches literal prefixes.
      if (raw.split("/")[1] !== parts[0]) return;
      parts.shift();
    }
    if (!isHostDocumentPath(parts)) return;
    return "/" + parts.join("/");
  } catch {
    return;
  }
}

/** Match literal Page paths, allowing the browser's UTF-8 URL encoding. */
export function pageRedirectSourcePath(url: string) {
  const path = documentPath(url, []);
  if (!path) return;
  const base = "https://host.invalid";
  if (new URL(path, base).pathname !== new URL(url, base).pathname) return;
  return path;
}

export function pageRedirectSourceError(url: string): string | undefined {
  const placeholder = url.match(/\[[^\[\]]+\]/)?.[0];
  if (placeholder)
    return `301 and 308 redirects are unavailable for dynamic URLs. This page uses the placeholder ${placeholder}.`;
  if (documentPath(url, []) !== url)
    return "301 and 308 redirects require a fixed public path in Details → Url.";
  return undefined;
}

export function pageRedirectError(
  page: IPageRedirectSource,
  languages: string[],
  others: IPageRedirectSource[] = [],
): string | undefined {
  if (page.variant !== "redirect") return;
  const sourceError = pageRedirectSourceError(page.url);
  if (sourceError) return sourceError;
  const redirect = rule(page);
  if (!redirect) return "Choose HTTP 301 or 308 and enter a destination.";
  const routes = new Map<string, IPageRedirect>();
  for (const other of others) {
    const next = rule(other);
    if (!next) continue;
    const path = documentPath(other.url, languages);
    if (path) routes.set(path, next);
  }
  const visited = new Set([page.url]);
  let next: IPageRedirect | undefined = redirect;
  while (next) {
    const path = documentPath(next.destination, languages, true);
    if (!path) return "Enter a local page path such as /blog.";
    if (visited.has(path)) return "This redirect would create a loop.";
    visited.add(path);
    next = routes.get(path);
  }
  return undefined;
}

/** Validate imported rules too, before sending a permanent response. */
export function resolvePageRedirect(
  url: string,
  pages: IPageRedirectSource[],
  languages: string[],
): IPageRedirect | undefined {
  if (!pages.length) return;
  const path = pageRedirectSourcePath(url);
  if (!path) return;
  const page = pages.find(
    (candidate) => candidate.variant === "redirect" && candidate.url === path,
  );
  if (page && !pageRedirectError(page, languages, pages)) return rule(page);
  return undefined;
}

/** An explicit destination language overrides the incoming language. */
export function localizedRedirectPath(
  destination: string,
  languages: string[],
  language: string,
) {
  if (!documentPath(destination, languages, true)) return;
  const route = resolveSeoRoute(destination, languages, language);
  return "/" + route.language + (route.pathname === "/" ? "" : route.pathname);
}

export const SEO_SITEMAP_MAX_URLS = 50_000;
export const SEO_SITEMAP_MAX_BYTES = 50 * 1024 * 1024;

/** Bound one enumeration independently from each XML file's protocol limit. */
export const SEO_SITEMAP_MAX_CANDIDATES = 1_000_000;

export const INDEXNOW_KEY_PATTERN = /^[A-Za-z0-9-]{8,128}$/;
/** Bound the live checks performed within one admin request. */
export const INDEXNOW_BATCH_SIZE = 10;
export const INDEXING_PAGE_SIZE = 50;

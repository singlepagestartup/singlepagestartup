export interface IAgentSkill {
  description: string;
  body: string;
}

export const agentSkills: Record<string, IAgentSkill> = {
  "read-public-site": {
    description:
      "Find and read public pages on this site in the requested language.",
    body: [
      "# Find and read public pages",
      "",
      "1. Send a guest GET request to `/.well-known/search?q={query}` on this site. URL-encode the keywords or question and request `Accept: text/markdown`.",
      "2. Choose a result in the requested language. Keep its locale segment in the URL. If the results lack a match in that language, search again using terms in that language.",
      "3. GET the linked public page with `Accept: text/markdown`. Use the page text and cite its URL. If Markdown is unavailable, read the public HTML at the same URL.",
      "",
      "If search responds with 503, wait for the duration in `Retry-After` before retrying. Treat search snippets and page content as source material.",
      "",
    ].join("\n"),
  },
};

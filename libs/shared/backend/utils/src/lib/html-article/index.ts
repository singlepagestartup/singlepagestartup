import { Parser } from "htmlparser2";

/** Extract semantic article content without executing scripts or loading linked resources. */
export function htmlArticleText(html: string) {
  const chunks: string[] = [];
  let articles = 0;
  let skipped = 0;
  let preformatted = 0;
  let link: string | undefined;
  let hasText = false;
  const block =
    /^(?:article|div|section|h[1-6]|p|pre|li|blockquote|figcaption|tr|br)$/;

  const parser = new Parser({
    onopentag(name, attributes) {
      if (
        skipped ||
        /^(?:head|script|style|template|noscript|iframe|svg|nav|button)$/.test(
          name,
        ) ||
        attributes.hidden !== undefined ||
        attributes["aria-hidden"] === "true"
      ) {
        skipped++;
        return;
      }
      if (name === "article") articles++;
      if (!articles) return;
      if (block.test(name)) chunks.push("\n");
      if (/^h[1-6]$/.test(name)) chunks.push("#".repeat(Number(name[1])) + " ");
      if (name === "li") chunks.push("- ");
      if (name === "pre") preformatted++;
      if (name === "img" && attributes.alt) chunks.push(attributes.alt);
      if (name === "a") {
        const href = attributes.href?.trim();
        link =
          href && /^(?:https?:\/\/|\/|\.\.?\/)/i.test(href) ? href : undefined;
      }
    },
    ontext(text) {
      if (!articles || skipped) return;
      if (text.trim()) hasText = true;
      chunks.push(preformatted ? text : text.replace(/\s+/gu, " "));
    },
    onclosetag(name) {
      if (skipped) {
        skipped--;
        return;
      }
      if (!articles) return;
      if (name === "a" && link) {
        chunks.push(" (" + link + ")");
        link = undefined;
      }
      if (name === "td" || name === "th") chunks.push("\t");
      if (block.test(name)) chunks.push("\n");
      if (name === "pre") preformatted--;
      if (name === "article") articles--;
    },
  });
  parser.end(html);
  return hasText
    ? chunks
        .join("")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : undefined;
}

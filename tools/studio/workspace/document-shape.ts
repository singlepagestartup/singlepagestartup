import { check as prettierCheck, resolveConfig } from "prettier";

import { documentVisibleText, parseDocument } from "./document";

/** Formatting and headings used by inherited documents. */
export interface IDocumentShapeFinding {
  requirement: string;
  detail: string;
}

/** Headings in reading order, with their level, as the document declares them. */
export function documentHeadings(source: string): string[] {
  const headings: string[] = [];
  let fence = "";
  let inComment = false;
  for (const line of parseDocument(source).body.split(/\r?\n/)) {
    // Comment markers in code and fence markers in comments are literal text.
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = "";
      continue;
    }
    if (marker && !inComment) {
      fence = marker[1];
      continue;
    }
    if (!inComment) {
      const heading = line.match(/^(#{1,6}) (.+)$/);
      if (heading) {
        const label = documentVisibleText(heading[2]).trim();
        if (label) headings.push(`${heading[1]} ${label}`);
      }
    }
    for (const [tag] of line.matchAll(/<!--|--!?>/g))
      inComment = tag === "<!--";
  }
  return headings;
}

/**
 * Every heading the framework declares exists in the layer that inherits it,
 * spelled the same way. A project adds sections its business needs; it does not
 * translate or drop the ones it inherits.
 */
export function findTranslatedHeadings({
  framework,
  project,
  projectPath,
}: {
  framework: string;
  project: string;
  projectPath: string;
}): IDocumentShapeFinding[] {
  if (!project.trim()) return [];
  const inherited = new Set(documentHeadings(framework));
  const declared = new Set<string>();
  const duplicates = new Set<string>();
  for (const heading of documentHeadings(project)) {
    // Section merges use the level-two heading as a key. Subheadings can
    // repeat under different sections, as they do in Design.
    if (
      heading.startsWith("## ") &&
      inherited.has(heading) &&
      declared.has(heading)
    )
      duplicates.add(heading);
    declared.add(heading);
  }
  const missing = [...inherited].filter((heading) => !declared.has(heading));
  const findings: IDocumentShapeFinding[] = [];
  if (missing.length)
    findings.push({
      requirement: `${projectPath} keeps every heading the framework declares`,
      detail: `Restore the missing or renamed headings ${missing.join(", ")} exactly as the framework spells them.`,
    });
  if (duplicates.size)
    findings.push({
      requirement: `${projectPath} declares each inherited section once`,
      detail: `Combine the repeated sections under one heading each in ${projectPath}. Check ${[...duplicates].join(", ")}.`,
    });
  return findings;
}

/**
 * The formatter that runs on commit decides the final bytes, so a check and a
 * stamp both have to read a document in that form. Reporting it keeps this tool
 * read-only: the repository's own format command does the writing.
 */
export async function findUnformattedDocuments(
  files: Array<{ path: string; source: string }>,
): Promise<IDocumentShapeFinding[]> {
  const findings: IDocumentShapeFinding[] = [];
  for (const { path, source } of files) {
    if (!source.trim()) continue;
    // The commit hook runs the Prettier CLI, which reads .editorconfig by
    // default while the API does not. Resolve it the same way or a document
    // that the hook leaves alone is reported as unformatted.
    const options = (await resolveConfig(path, { editorconfig: true })) ?? {};
    if (await prettierCheck(source, { ...options, filepath: path })) continue;
    findings.push({
      requirement: `${path} is already in its committed form`,
      detail:
        "The commit hook formats Markdown, so this body still changes after it is approved. Run the repository's format command. Review history remains separate from navigation.",
    });
  }
  return findings;
}

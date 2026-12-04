export interface ITokenPageSection {
  title: string;
  paragraphs: string[];
}

export interface ITokenPageContent {
  hero: ITokenPageSection;
  deposit: ITokenPageSection;
  exchange: ITokenPageSection;
  work: ITokenPageSection;
  labels: Record<string, string>;
}

function readSection(text: string, name: string): string {
  return (
    text
      .split(`<!-- section: ${name} -->`)[1]
      ?.split("<!-- section:")[0]
      .trim() ?? ""
  );
}

function readCopy(text: string): ITokenPageSection {
  return {
    title: text.match(/^## (.+)$/m)?.[1] ?? "",
    paragraphs: text
      .replace(/^## .+$/m, "")
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter((paragraph) => paragraph && !paragraph.startsWith("|")),
  };
}

function readRows(text: string): string[][] {
  return text
    .split("\n")
    .filter((line) => line.trim().startsWith("|"))
    .slice(2)
    .map((line) =>
      line
        .trim()
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim()),
    );
}

export function parseTokenPage(text: string): ITokenPageContent {
  const section = (name: string) => readSection(text, name);
  return {
    hero: readCopy(section("hero")),
    deposit: readCopy(section("deposit")),
    exchange: readCopy(section("exchange")),
    work: readCopy(section("work")),
    labels: Object.fromEntries(readRows(section("controls"))),
  };
}

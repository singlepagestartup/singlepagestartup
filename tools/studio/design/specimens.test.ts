/**
 * BDD Suite: Required Design specimens
 * Given Design ships rendered specimens rather than rules alone
 * When a layer documents an interface language
 * Then the specimens that prove it must exist in the layout that actually renders
 */

import { describe, expect, test } from "bun:test";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  findMissingSpecimens,
  findSpecimenDeviations,
  requiredSpecimens,
  validateRequiredSpecimens,
} from "./specimens";

const everySpecimen = [...Object.keys(requiredSpecimens), "dark-pair"];

function kit(ids: string[]): string {
  return ids
    .map((id) => `<article data-specimen="${id}"><p>Specimen</p></article>`)
    .join("\n");
}

const darkColumn = `
### Semantic color system

| Role   | Light     | Dark      | Usage         |
| ------ | --------- | --------- | ------------- |
| Canvas | \`#F7F6F2\` | \`#111111\` | Primary field |
`;

const lightOnly = `
### Semantic color system

| Role   | Light     | Usage         |
| ------ | --------- | ------------- |
| Canvas | \`#F7F6F2\` | Primary field |
`;

function design(body: string, frontmatter = ""): string {
  const head = frontmatter ? `---\n${frontmatter}\n---\n\n` : "";
  return `${head}# Design\n${body}\n## Interface and product surfaces\n\nRules.\n`;
}

async function workspace(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "sps-specimens-"));
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(root, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
  }
  return root;
}

const layout = `sections:
  - { id: colors, builtin: colors }
  - id: kit
    title: Interface kit
    source: kit.html
`;

describe("required Design specimens", () => {
  /**
   * BDD Scenario: Accept a complete kit
   * Given every required specimen declares itself in a rendered section
   * When the workspace is validated
   * Then nothing is reported
   */
  test("unfinished comments cannot supply missing specimen declarations", async () => {
    const root = await workspace({
      "design/singlepage.md": design(darkColumn),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": `${kit(everySpecimen.filter((id) => id !== "actions"))}\n<!-- <article data-specimen="actions">Hidden</article>`,
    });
    const missing = await findMissingSpecimens(root);
    expect(
      missing.some(
        (item) => item.requirement === "Design declares a `actions` specimen",
      ),
    ).toBe(true);
  });

  test("accepts a layout that renders every required specimen", async () => {
    const root = await workspace({
      "design/singlepage.md": design(darkColumn),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(everySpecimen),
      "design/startup.md": "",
      "design/startup/layout.yaml": "{}",
    });

    expect(await findMissingSpecimens(root)).toEqual([]);
    await expect(validateRequiredSpecimens(root)).resolves.toBeUndefined();
  });

  /**
   * BDD Scenario: Check the localized document against the resolved project kit
   * Given the Russian framework documents both themes
   * When a Startup kit omits the standard table and the theme pair
   * Then both omissions are reported while optional work pages remain optional
   */
  test("checks Russian headings and theme columns in inherited Design rules", async () => {
    const root = await workspace({
      "design/singlepage.md": `# Дизайн
### Цвета по назначению

| Роль | Светлая тема | Тёмная тема |
| --- | --- | --- |
| Фон | #ffffff | #111111 |

## Интерфейс и поверхности продуктов

Правила.`,
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(everySpecimen),
      "design/startup/layout.yaml": layout,
      "design/startup/kit.html": kit(
        Object.keys(requiredSpecimens).filter((id) => id !== "data-table"),
      ),
    });

    expect(
      (await findMissingSpecimens(root)).map(({ requirement }) => requirement),
    ).toEqual([
      "Design declares a `data-table` specimen",
      "Design declares a `dark-pair` specimen",
    ]);
  });

  /**
   * BDD Scenario: Icon cards do not replace the icon system
   * Given the interface kit renders icon cards but no dedicated Icons block
   * When the workspace is validated
   * Then the missing icon system is reported even though icons appear in cards
   */
  test("requires the Icons block separately from icon cards", async () => {
    const root = await workspace({
      "design/singlepage.md": design(lightOnly),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(
        Object.keys(requiredSpecimens).filter((id) => id !== "icons"),
      ),
      "design/startup.md": "",
      "design/startup/layout.yaml": "{}",
    });

    expect(
      (await findMissingSpecimens(root)).map(({ requirement }) => requirement),
    ).toEqual(["Design declares a `icons` specimen"]);
    await expect(validateRequiredSpecimens(root)).rejects.toThrow(
      'data-specimen="icons"',
    );
  });

  /**
   * BDD Scenario: Catch an interface language with no proof
   * Given Design documents interface rules but renders no specimen
   * When the workspace is validated
   * Then every required specimen is reported and validation fails
   */
  test("reports each missing specimen and fails validation", async () => {
    const root = await workspace({
      "design/singlepage.md": design(lightOnly),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": "<p>No specimens here.</p>",
      "design/startup.md": "",
      "design/startup/layout.yaml": "{}",
    });

    const findings = await findMissingSpecimens(root);

    expect(findings).toHaveLength(Object.keys(requiredSpecimens).length);
    expect(findings[0].requirement).toContain("actions");
    await expect(validateRequiredSpecimens(root)).rejects.toThrow(
      "without the specimens that prove it",
    );
  });

  /**
   * BDD Scenario: Leave a project without an interface language alone
   * Given Design never documents an interface section
   * When the workspace is validated
   * Then no specimen is owed
   */
  test("owes nothing when Design documents no interface language", async () => {
    const root = await workspace({
      "design/singlepage.md": "# Design\n\n## Photography\n\nRules.\n",
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": "<p>Unrelated.</p>",
      "design/startup.md": "",
      "design/startup/layout.yaml": "{}",
    });

    expect(await findMissingSpecimens(root)).toEqual([]);
  });

  /**
   * BDD Scenario: Owe the dark pair only when a dark column exists
   * Given a colour system without a Dark column
   * When the workspace is validated
   * Then the dark pair is not required while the rest still is
   */
  test("requires the dark pair only when the colour system declares one", async () => {
    const withoutDark = await workspace({
      "design/singlepage.md": design(lightOnly),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(Object.keys(requiredSpecimens)),
      "design/startup.md": "",
      "design/startup/layout.yaml": "{}",
    });
    const withDark = await workspace({
      "design/singlepage.md": design(darkColumn),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(Object.keys(requiredSpecimens)),
      "design/startup.md": "",
      "design/startup/layout.yaml": "{}",
    });

    expect(await findMissingSpecimens(withoutDark)).toEqual([]);
    expect(
      (await findMissingSpecimens(withDark)).map(
        ({ requirement }) => requirement,
      ),
    ).toEqual(["Design declares a `dark-pair` specimen"]);
  });

  /**
   * BDD Scenario: Allow an attributed omission
   * Given a specimen is recorded as out of scope with its reason
   * When the workspace is validated
   * Then that specimen is not owed while an unexplained one still is
   */
  test("accepts an omission that carries a reason and rejects a bare one", async () => {
    const files = (frontmatter: string) => ({
      "design/singlepage.md": design(lightOnly, frontmatter),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(
        Object.keys(requiredSpecimens).filter((id) => id !== "item-grid"),
      ),
      "design/startup.md": "",
      "design/startup/layout.yaml": "{}",
    });
    const explained = await workspace(
      files(
        "interface_review:\n  omitted_specimens:\n    item-grid: This product lists nothing repeatable.",
      ),
    );
    const bare = await workspace(
      files("interface_review:\n  omitted_specimens:\n    item-grid: ''"),
    );

    expect(await findMissingSpecimens(explained)).toEqual([]);
    expect(
      (await findMissingSpecimens(bare)).map(({ requirement }) => requirement),
    ).toEqual(["Design declares a `item-grid` specimen"]);
  });

  /**
   * BDD Scenario: Read the layout that actually renders
   * Given a startup layout replaces the base and omits the kit section
   * When the workspace is validated
   * Then the base specimens no longer count because they are not rendered
   */
  test("counts only specimens reachable through the resolved layout", async () => {
    const root = await workspace({
      "design/singlepage.md": design(lightOnly),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(Object.keys(requiredSpecimens)),
      "design/startup.md": "",
      "design/startup/layout.yaml":
        "sections:\n  - { id: colors, builtin: colors }\n",
    });

    expect(await findMissingSpecimens(root)).toHaveLength(
      Object.keys(requiredSpecimens).length,
    );
  });
});

/**
 * BDD Suite: The framework owns the wrapper
 * Given a project restyles a block rather than renaming or inventing one
 * When its Design layout and kit are inspected
 * Then any renamed section, translated specimen heading or unknown block is reported
 */
describe("specimen catalogue", () => {
  const frameworkLayout = `sections:
  - id: interface-kit
    title: Interface kit
    source: kit.html
`;

  function projectLayout(title: string): string {
    return `sections:
  - id: interface-kit
    title: ${title}
    source: kit.html
`;
  }

  function article(id: string, heading: string): string {
    return `<article data-specimen="${id}"><h3>${heading}</h3><p>Body</p></article>`;
  }

  const frameworkFiles = {
    "design/singlepage/layout.yaml": frameworkLayout,
    "design/singlepage/kit.html": article("actions", "Actions"),
  };

  /**
   * BDD Scenario: A project that only restyles its blocks
   * Given a kit whose section and specimen keep the framework names
   * When the workspace is inspected
   * Then nothing is reported however different the content is
   */
  test("accepts a project that keeps every framework name", async () => {
    const root = await workspace({
      ...frameworkFiles,
      "design/startup/layout.yaml": projectLayout("Interface kit"),
      "design/startup/kit.html": `<article data-specimen="actions"><h3>Actions</h3><p>Совсем другая подача</p></article>`,
    });

    expect(await findSpecimenDeviations(root)).toEqual([]);
  });

  /**
   * BDD Scenario: A section renamed downstream
   * Given a project layout that translates the section title
   * When the workspace is inspected
   * Then the renamed section is reported with both names
   */
  test("reports a section the project renamed", async () => {
    const root = await workspace({
      ...frameworkFiles,
      "design/startup/layout.yaml": projectLayout("Интерфейсный набор"),
      "design/startup/kit.html": article("actions", "Actions"),
    });

    const findings = await findSpecimenDeviations(root);

    expect(findings).toHaveLength(1);
    expect(findings[0].detail).toContain("Интерфейсный набор");
    expect(findings[0].detail).toContain("Interface kit");
  });

  /**
   * BDD Scenario: A specimen heading translated downstream
   * Given a kit that heads a catalogued block with its own wording
   * When the workspace is inspected
   * Then the heading is reported against the framework title
   */
  test("reports a specimen the project renamed", async () => {
    const root = await workspace({
      ...frameworkFiles,
      "design/startup/layout.yaml": projectLayout("Interface kit"),
      "design/startup/kit.html": article("actions", "Ступени действия"),
    });

    const findings = await findSpecimenDeviations(root);

    expect(findings).toHaveLength(1);
    expect(findings[0].requirement).toContain("actions");
    expect(findings[0].detail).toContain("Ступени действия");
  });

  /**
   * BDD Scenario: A block that exists in no layer of the framework
   * Given a kit that declares a specimen the catalogue never defines
   * When the workspace is inspected
   * Then the invented block is reported instead of silently shipping
   */
  test("reports a specimen the catalogue does not define", async () => {
    const root = await workspace({
      ...frameworkFiles,
      "design/startup/layout.yaml": projectLayout("Interface kit"),
      "design/startup/kit.html": `${article("actions", "Actions")}\n${article("pricing-ladder", "Pricing ladder")}`,
    });

    const findings = await findSpecimenDeviations(root);

    expect(findings).toHaveLength(1);
    expect(findings[0].detail).toContain("pricing-ladder");
  });

  /**
   * BDD Scenario: The framework layer itself
   * Given a workspace where no project layer owns a Design layout
   * When it is inspected
   * Then the framework owes nothing to itself
   */
  test("owes nothing when only the framework layer has a layout", async () => {
    const root = await workspace({
      ...frameworkFiles,
      "design/startup/layout.yaml": "{}",
    });

    expect(await findSpecimenDeviations(root)).toEqual([]);
  });
});

/** Source inspection must distinguish rendered declarations from quoted examples. */
describe("grouped interactive catalogue", () => {
  test("reads nested TSX declarations and ignores comments and strings", async () => {
    const root = await workspace({
      "design/singlepage.md": design(lightOnly),
      "design/singlepage/layout.yaml": `sections:\n  - id: interface-kit\n    title: Interface kit\n    children:\n      - { id: kit-inputs, title: Inputs, source: kit/Inputs.tsx }\n`,
      "design/singlepage/kit/Inputs.tsx": `
// <Specimen id="actions" title="Actions" />
const quoted = '<article data-specimen="icons"><h3>Icons</h3></article>';
export default function Inputs() { return <Specimen id="fields" title="Fields and data rows"><input /></Specimen>; }
`,
    });
    const missing = (await findMissingSpecimens(root)).map(
      (item) => item.requirement,
    );
    expect(missing).not.toContain("Design declares a `fields` specimen");
    expect(missing).toContain("Design declares a `actions` specimen");
    expect(missing).toContain("Design declares a `icons` specimen");
    expect(await findSpecimenDeviations(root)).toEqual([]);
  });

  test("does not count an unselected file or inherited base after a layer replacement", async () => {
    const root = await workspace({
      "design/singlepage.md": design(lightOnly),
      "design/singlepage/layout.yaml": layout,
      "design/singlepage/kit.html": kit(everySpecimen),
      "design/startup/layout.yaml": `sections:\n  - id: interface-kit\n    title: Interface kit\n    children:\n      - { id: kit-inputs, title: Inputs, source: kit/Inputs.tsx }\n`,
      "design/startup/kit/Inputs.tsx": `export default () => <Specimen id="fields" title="Fields and data rows"><input /></Specimen>;`,
      "design/startup/Unselected.tsx": `export default () => <Specimen id="actions" title="Actions"><button>Go</button></Specimen>;`,
    });
    const missing = (await findMissingSpecimens(root)).map(
      (item) => item.requirement,
    );
    expect(missing).toContain("Design declares a `actions` specimen");
    expect(missing).not.toContain("Design declares a `fields` specimen");
  });

  test("validates canonical names in nested JSX on the framework itself", async () => {
    const root = await workspace({
      "design/singlepage/layout.yaml": `sections:\n  - id: interface-kit\n    title: Interface kit\n    children:\n      - { id: kit-actions, title: Actions, source: Actions.tsx }\n`,
      "design/singlepage/Actions.tsx": `export default () => <><Specimen id="actions" title="Other name" /><Specimen id="made-up" title="Unknown" /></>;`,
    });
    const findings = await findSpecimenDeviations(root);
    expect(findings).toHaveLength(2);
    expect(findings.some((item) => item.detail.includes("Other name"))).toBe(
      true,
    );
    expect(findings.some((item) => item.detail.includes("made-up"))).toBe(true);
  });
});

describe("composition dependencies", () => {
  test("requires content blocks to name their Interface kit components", async () => {
    const files = {
      "design/singlepage/layout.yaml": `sections:\n  - { id: content-blocks, title: Content blocks, source: Cards.tsx }\n`,
      "design/singlepage/Cards.tsx": `export default () => <article data-specimen="item-grid"><h3>Repeated item grid</h3></article>;`,
    };
    const missing = await workspace(files);
    expect((await findSpecimenDeviations(missing))[0].requirement).toContain(
      "declares its components",
    );
    const unknown = await workspace({
      ...files,
      "design/singlepage/Cards.tsx": files[
        "design/singlepage/Cards.tsx"
      ].replace(
        'data-specimen="item-grid"',
        'data-specimen="item-grid" data-composes="invented"',
      ),
    });
    expect((await findSpecimenDeviations(unknown))[0].requirement).toContain(
      "uses catalogued components",
    );
    const valid = await workspace({
      ...files,
      "design/singlepage/Cards.tsx": files[
        "design/singlepage/Cards.tsx"
      ].replace(
        'data-specimen="item-grid"',
        'data-specimen="item-grid" data-composes="actions status icons"',
      ),
    });
    expect(await findSpecimenDeviations(valid)).toEqual([]);
  });
});

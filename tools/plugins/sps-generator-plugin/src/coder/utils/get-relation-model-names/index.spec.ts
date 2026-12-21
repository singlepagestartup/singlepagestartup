import { relationIdColumns, util as names } from "./index";

const ownerModule = "crm";

describe("relation physical endpoint names", () => {
  it("preserves existing abbreviated names when both PostgreSQL identifiers are distinct", () => {
    const left = names({ ownerModule, module: ownerModule, name: "widget" });
    const right = names({
      ownerModule,
      module: "website-builder",
      name: "widget",
    });

    expect(relationIdColumns(left, right)).toEqual(["wt_id", "we_br_me_wt_id"]);
  });

  it("uses the full endpoint identifiers when two abbreviations coincide", () => {
    const left = names({ ownerModule, module: ownerModule, name: "input" });
    const right = names({ ownerModule, module: ownerModule, name: "int" });

    expect(relationIdColumns(left, right)).toEqual(["input_id", "int_id"]);
    expect(relationIdColumns(right, left)).toEqual(["int_id", "input_id"]);
  });

  it("uses deterministic role identifiers when truncation would exceed PostgreSQL's byte limit", () => {
    // All the words abbreviate to the same pair, and the abbreviation itself
    // is longer than 63 UTF-8 bytes.
    const left = names({
      ownerModule,
      module: ownerModule,
      name: Array(24).fill("émeré").join("-"),
    });
    const right = names({
      ownerModule,
      module: ownerModule,
      name: Array(24).fill("écrireé").join("-"),
    });

    const columns = relationIdColumns(left, right);
    expect(columns).toEqual(["left_id", "right_id"]);
    expect(columns.every((name) => Buffer.byteLength(name, "utf8") <= 63)).toBe(
      true,
    );
    expect(relationIdColumns(left, right)).toEqual(columns);
  });
});

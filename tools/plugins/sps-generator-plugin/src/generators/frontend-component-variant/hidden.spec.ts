import { globSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { IComponentProps as IWalletProps } from "@sps/billing/models/wallet/frontend/component";
import type { IComponentProps as ISubjectsToFilesProps } from "@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component";
import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";

const root = resolve(__dirname, "../../../../../..");

it("registers the hidden variant and its props for every model and relation component", () => {
  const entities = ["models", "relations"].flatMap((kind) =>
    globSync(
      `libs/modules/*/${kind}/*/frontend/component/src/lib/singlepage/variants.ts`,
      { cwd: root },
    ),
  );
  expect(entities.length).toBeGreaterThan(0);

  const missing = entities.flatMap((file) => {
    const registry = readFileSync(join(root, file), "utf8");
    const props = readFileSync(
      join(root, dirname(file), "interface.ts"),
      "utf8",
    );
    return /\bhidden:\s*Hidden\b/.test(registry) &&
      /(?:=|\|)\s*IHiddenComponentProps\b/.test(props)
      ? []
      : [file];
  });
  expect(missing).toEqual([]);
});

it("accepts hidden through the effective model and relation props with no record input", () => {
  const wallet: Extract<IWalletProps, { variant: "hidden" }> = {
    variant: "hidden",
    language: "en",
  };
  const subjectsToFiles: Extract<ISubjectsToFilesProps, { variant: "hidden" }> =
    {
      variant: "hidden",
      language: "en",
    };

  expect(Hidden(wallet)).toBeNull();
  expect(Hidden(subjectsToFiles)).toBeNull();
});

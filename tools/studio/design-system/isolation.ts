import path from "node:path";

/** Exact UI-only public entries shared by Studio and production. No package barrels. */
const pureEntries = new Map([
  ["@sps/shared-utils/metadata", "libs/shared/utils/src/lib/metadata/index.ts"],
  [
    "@sps/shared-frontend-client-utils/chat-scroll",
    "libs/shared/frontend/client/utils/src/lib/chat-scroll/index.ts",
  ],
  [
    "@sps/shared-utils/chat-scroll",
    "libs/shared/utils/src/lib/constants/chat-scroll.ts",
  ],
  [
    "@sps/ui-adapter/metadata-editor",
    "libs/shared/ui/adapter/src/lib/metadata-editor/index.tsx",
  ],
  [
    "@sps/ui-adapter/chat-workspace",
    "libs/shared/ui/adapter/src/lib/chat-workspace/index.tsx",
  ],
  ["@sps/ui-adapter/toast", "libs/shared/ui/adapter/src/lib/toast/index.tsx"],
  [
    "@sps/ui-adapter/model-picker",
    "libs/shared/ui/adapter/src/lib/model-picker/index.tsx",
  ],
  [
    "@sps/ui-adapter/openai-work-model-picker",
    "libs/shared/ui/adapter/src/lib/model-picker/OpenAIWorkModelPicker.tsx",
  ],
  [
    "@sps/shared-utils/provider-models",
    "libs/shared/utils/src/lib/provider-models/index.ts",
  ],
  [
    "@sps/shared-frontend-client-utils/cn",
    "libs/shared/frontend/client/utils/src/lib/cn/index.ts",
  ],
  [
    "@sps/shared-ui-shadcn/form/styles",
    "libs/shared/ui/shadcn/src/lib/form/styles.ts",
  ],
  [
    "@sps/shared-ui-shadcn/select/primitives",
    "libs/shared/ui/shadcn/src/lib/select/primitives.tsx",
  ],
  [
    "@sps/shared-ui-shadcn/select/SearchMultiSelect",
    "libs/shared/ui/shadcn/src/lib/select/SearchMultiSelect.tsx",
  ],
  ...[
    "alert-dialog",
    "sheet",
    "skeleton",
    "table",
    "tabs",
    "badge",
    "button",
    "calendar",
    "checkbox",
    "radio-group",
    "command",
    "dialog",
    "dropdown-menu",
    "floating-toolbar",
    "formula-editor",
    "input",
    "input-otp",
    "toggle",
    "toggle-group",
    "textarea",
    "popover",
  ].map(
    (control) =>
      [
        `@sps/shared-ui-shadcn/${control}`,
        `libs/shared/ui/shadcn/src/lib/${control}/index.tsx`,
      ] as const,
  ),
  // Keep the specific subpaths first. Bare names resolve to UI-only exports.
  [
    "@sps/shared-frontend-components",
    "libs/shared/frontend/components/src/studio.ts",
  ],
  ["@sps/shared-ui-shadcn", "libs/shared/ui/shadcn/src/studio.ts"],
  ["@sps/shared-utils", "libs/shared/utils/src/lib/diagnostics/index.ts"],
  [
    "@sps/shared-frontend-client-utils",
    "libs/shared/frontend/client/utils/src/lib/cn/index.ts",
  ],
]);

export function pureStudioAliases(root: string): Record<string, string> {
  return Object.fromEntries(
    [...pureEntries].map(([name, file]) => [name, path.join(root, file)]),
  );
}

export function pureStudioUtility(
  root: string,
  specifier: string,
  importer?: string,
): string | undefined {
  // The shadcn controls use the public cn export. Studio code must still use
  // a narrow utility entry instead of importing the whole client library.
  if (
    specifier === "@sps/shared-frontend-client-utils" &&
    !importer?.startsWith(
      path.join(root, "libs/shared/ui/shadcn/src") + path.sep,
    )
  )
    return undefined;
  const file = pureEntries.get(specifier);
  return file ? path.join(root, file) : undefined;
}

export function isPureStudioUtilityFile(root: string, file: string): boolean {
  if (
    [...pureEntries.values()].some((entry) => path.join(root, entry) === file)
  )
    return true;
  return (
    file ===
      path.join(
        root,
        "libs/shared/utils/src/lib/constants/provider-models.ts",
      ) ||
    file ===
      path.join(root, "libs/shared/utils/src/lib/types/diagnostics.ts") ||
    file ===
      path.join(
        root,
        "libs/shared/frontend/components/src/lib/singlepage/admin/form/FormDialog.tsx",
      ) ||
    file ===
      path.join(
        root,
        "libs/shared/frontend/components/src/lib/singlepage/admin-v2/form/relations.tsx",
      ) ||
    [
      "libs/shared/frontend/components/src/lib/singlepage/admin-v2/diagnostics",
      "libs/shared/utils/src/lib/metadata",
      "libs/shared/ui/adapter/src/lib/chat-workspace",
      "libs/shared/ui/adapter/src/lib/toast",
      "libs/shared/ui/adapter/src/lib/icons",
      "libs/shared/ui/adapter/src/lib/model-picker",
    ].some((entry) => file.startsWith(path.join(root, entry) + path.sep))
  );
}

export function isPureStudioExternal(specifier: string): boolean {
  return [
    "@radix-ui/react-alert-dialog",
    "@radix-ui/react-checkbox",
    "@radix-ui/react-radio-group",
    "@radix-ui/react-dialog",
    "@radix-ui/react-select",
    "@radix-ui/react-dropdown-menu",
    "@radix-ui/react-popover",
    "@radix-ui/react-slot",
    "@radix-ui/react-tabs",
    "@radix-ui/react-toggle",
    "@radix-ui/react-toggle-group",
    "input-otp",
    "class-variance-authority",
    "clsx",
    "cmdk",
    "lucide-react",
    "react",
    "react-day-picker",
    "sonner",
    "tailwind-merge",
    "zod",
  ].includes(specifier);
}

export function pureStudioUtilities(root: string): string[] {
  return [...pureEntries.values()].map((entry) => path.join(root, entry));
}

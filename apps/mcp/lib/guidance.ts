export interface IProjectTaskRoute {
  intent: string;
  read: string[];
  createOrChange: string[];
  verify: string[];
}

export interface IProjectGuide {
  project: {
    name: string;
    purpose: string;
    repositoryShape: string[];
  };
  mcpBoundary: {
    manages: string[];
    doesNotManage: string[];
    sourceCodeTaskRule: string;
  };
  architecture: {
    entitySystem: string[];
    backend: string[];
    frontend: string[];
    documentationOrder: string[];
  };
  contentComposition: {
    principle: string;
    pageGraph: string[];
    warning: string;
  };
  taskWorkflow: string[];
  taskRoutes: IProjectTaskRoute[];
  nonNegotiableRules: string[];
  guidanceEndpoints: {
    tools: string[];
    resources: string[];
    prompt: string;
  };
}

export interface IContentOperationFlow {
  operation: string;
  steps: string[];
}

export interface IContentOperationsGuide {
  protocol: string[];
  connectorInvariant: string;
  ambiguityRule: string;
  phases: Array<{
    phase: string;
    requirements: string[];
  }>;
  statuses: Array<{
    status: "VERIFIED" | "NOT_APPLIED" | "UNKNOWN";
    meaning: string;
  }>;
  operationFlows: IContentOperationFlow[];
  reportFields: string[];
  antiPatterns: string[];
}

export const PROJECT_GUIDE_RESOURCE_URI = "singlepagestartup://project-guide";
export const CONTENT_OPERATIONS_GUIDE_RESOURCE_URI =
  "singlepagestartup://content-operations-guide";

export const MUTATION_SAFETY_DESCRIPTION =
  " Read project-guide and content-operations-guide first. Safety: read and impact-check first; dry-run and commit through this same connector and tool; read back and compare persisted state; an ambiguous response means UNKNOWN.";

export const DELETE_SAFETY_DESCRIPTION =
  " Read project-guide and content-operations-guide first. Check impact, use the matching delete preview and pass its token through this same connector. Then read back with deleted set to only. An ambiguous response means UNKNOWN.";

export const RESTORE_SAFETY_DESCRIPTION =
  " Read project-guide and content-operations-guide first. Check the deleted record and its relations in this same connector, then read back the active record. An ambiguous response means UNKNOWN.";

export const DESTROY_SAFETY_DESCRIPTION =
  " Read project-guide and content-operations-guide first. Check impact and confirm permanent removal. Use the exact destroy preview token and deletedAt through this same connector. Then read back both active and deleted views. An ambiguous response means UNKNOWN.";

export const PROJECT_GUIDE: IProjectGuide = {
  project: {
    name: "SinglePageStartup",
    purpose:
      "A modular Nx framework for building API-backed web products from reusable business modules, explicit models, and explicit relations.",
    repositoryShape: [
      "apps/api is the only hosted Bun + Hono backend application.",
      "apps/host is the Next.js App Router frontend.",
      "apps/mcp exposes compact, authenticated content and data operations through the same SDK/API runtime path as the application.",
      "libs/modules/<module>/models/<model> owns business entities.",
      "libs/modules/<module>/relations/<relation> owns links between entities.",
    ],
  },
  mcpBoundary: {
    manages: [
      "Discovering modules, models, relations, schemas, fields, variants, and supported operations.",
      "Reading, counting, creating, updating, deleting, restoring and permanently removing SinglePageStartup model and relation records.",
      "Resolving page composition graphs and safely updating localized page content.",
      "Creating file-storage.file records from public URLs or base64 content.",
    ],
    doesNotManage: [
      "Editing TypeScript, React, Tailwind, migrations, deployment files, or other source code.",
      "Bypassing apps/api, SDK providers, RBAC, validation, or relation models with direct database writes.",
      "Inventing modules, entities, fields, variants, or relation semantics that are absent from MCP discovery and schema results.",
    ],
    sourceCodeTaskRule:
      "If the requested outcome requires new behavior, UI, schema, middleware, or deployment changes rather than data changes, state that MCP cannot perform the source-code change. A code-capable agent must read repository documentation and modify the owning source module instead.",
  },
  architecture: {
    entitySystem: [
      "Models own records and their fields.",
      "Relations are first-class records that own links between models.",
      "Cross-module links are represented by named relation entities; do not emulate a relation by guessing foreign-key fields on a model.",
      "Use module-list, then model-schema or relation-schema, before constructing queries or writes.",
    ],
    backend: [
      "The backend layering order is Repository -> Service -> Controller -> App.",
      "Only apps/api/app.ts hosts the Hono backend.",
      "Module route middleware belongs in the module backend middleware package; controllers compose routes, middleware instances, and handlers.",
      "Schema changes use the matching Nx repository-generate target. Migration SQL and Drizzle journal/snapshot files are not handwritten.",
      "Repository data snapshots are not edited to implement runtime behavior or UI fixes.",
    ],
    frontend: [
      "Frontend data access uses module SDK providers: Provider, clientApi, serverApi, or the matching model/relation SDK.",
      'Relation components use variant="find" and filters in apiProps.params.filters.and.',
      "TailwindCSS and the shared shadcn preset are used instead of ad-hoc CSS.",
      "Component variants follow interface.ts -> index.tsx -> Component.tsx, with ClientComponent.tsx only when a client boundary is required.",
    ],
    documentationOrder: [
      "Read the root README.md or AI_GUIDE.md for repository-wide context.",
      "Read libs/modules/<module>/README.md for module ownership and concepts.",
      "Read the selected model or relation README.md for entity-specific behavior.",
      "Inspect targeted source code only after documentation does not answer the question.",
    ],
  },
  contentComposition: {
    principle:
      "Visible page content is composed through host records and explicit relations to external module widgets.",
    pageGraph: [
      "Create or select the external content widget in its owning module, for example website-builder.widget or blog.widget.",
      "Create or select the host.widget that acts as the page composition container.",
      "Relate host.page to host.widget through host.pages-to-widgets.",
      "Relate host.widget to the external widget through host.widgets-to-external-widgets.",
    ],
    warning:
      "Creating only a host.widget or only an external widget is insufficient; the page graph must be complete for content to render.",
  },
  taskWorkflow: [
    "Read project-guide before the first SinglePageStartup operation in a task.",
    "Classify the task as runtime data/content work or source-code work.",
    "For scoped user actions inspect sdk-methods and use sdk-call. For direct record work call module-list and the relevant model-schema or relation-schema.",
    "Resolve exact records with count/find/get or resolve a URL with page-preview.",
    "Inspect relation and shared-entity impact before every mutation.",
    "Read content-operations-guide and follow its full mutation protocol.",
    "Report verified persisted state, not only the mutation response.",
  ],
  taskRoutes: [
    {
      intent:
        "Manage my publications, store, products or offers as the signed-in user",
      read: [
        "content-operations-guide",
        "sdk-methods for the exact rbac.subject method and props",
        "sdk-call with rbac.subject.articleWorkspace for author profiles or rbac.subject.ecommerceModuleCatalogContext for the seller",
      ],
      createOrChange: [
        "Use sdk-call with the selected Subject method. For an article use rbac.subject.createArticle. Direct model and relation writes require separate administrative access.",
      ],
      verify: [
        "Read the saved resource through the corresponding Subject SDK method and check the returned fields.",
      ],
    },
    {
      intent: "Inspect existing business data or configuration",
      read: [
        "module-list",
        "model-schema or relation-schema",
        "model-record-count/find/get or relation-record-count/find/get",
      ],
      createOrChange: [
        "No write unless the user explicitly requested a change.",
      ],
      verify: ["Cite the exact selector, id, and fields returned by MCP."],
    },
    {
      intent: "Create a business entity",
      read: [
        "Check for an applicable Subject method first. Use the record workflow below only with direct CRUD permissions.",
        "model-schema",
        "model-record-find using the natural key to prevent duplicates",
        "relation schemas required to connect the new record",
      ],
      createOrChange: [
        "Dry-run model-record-create, then commit through the same connector and tool.",
        "Create explicit relation records required to place or associate the entity.",
      ],
      verify: [
        "Read the returned model id.",
        "Read every created relation and confirm the complete graph.",
      ],
    },
    {
      intent: "Change an existing entity",
      read: [
        "model-schema or relation-schema",
        "get the exact target id",
        "find relations that reference the target",
      ],
      createOrChange: [
        "Patch only requested fields.",
        "Dry-run and commit through the same connector and tool.",
      ],
      verify: [
        "Read the same id back and compare requested fields.",
        "Confirm related records were not changed outside the approved impact.",
      ],
    },
    {
      intent: "Change text or content visible at a URL",
      read: [
        "page-preview with the URL and optional language, externalModule, targetText, or widgetId",
        "select exactly one external widget candidate and capture its externalSelector and externalWidget.id",
        "model-schema for the selected external model, then model-record-get for the exact widget id",
      ],
      createOrChange: [
        "Build a model-record-update patch containing the complete current localized object with only the requested locale changed.",
        "Call model-record-update with dryRun true, then commit the identical selector, id, and data with dryRun false.",
      ],
      verify: [
        "Run model-record-get for the same id and page-preview for the same URL.",
        "Compare the target locale and confirm other locales remain unchanged.",
      ],
    },
    {
      intent: "Connect or disconnect entities",
      read: [
        "relation-schema",
        "get both endpoint records",
        "find existing matching relations",
      ],
      createOrChange: [
        "Create, update, or delete the explicit relation record.",
        "Do not patch guessed relation fields onto model records.",
      ],
      verify: ["Read or find the exact relation after the operation."],
    },
    {
      intent:
        "Change application behavior, UI, schema, middleware, or deployment",
      read: [
        "AI_GUIDE.md",
        "root README.md",
        "owning module and entity README files",
        "targeted source files",
      ],
      createOrChange: [
        "Use a code-capable repository workflow; MCP content tools are not a source-code editor.",
      ],
      verify: [
        "Run the owning Nx tests, TypeScript, ESLint, and scenario checks appropriate to the change.",
      ],
    },
  ],
  nonNegotiableRules: [
    "Do not guess when discovery, schema, record identity, or impact is ambiguous.",
    "Do not change a shared entity without enumerating all linked records and confirming broader impact.",
    "Do not switch connector namespaces between dry-run, commit, and read-back.",
    "Do not report success until persisted state has been read back and compared.",
    "Do not report connector unavailability from an empty or malformed write response; the operation status is UNKNOWN until read-back.",
    "Do not retry an unverified create before searching for the potentially created record.",
    "Do not expose or store JWTs, RBAC secrets, OAuth tokens, or other credentials in tool arguments or repository files.",
  ],
  guidanceEndpoints: {
    tools: [
      "project-guide",
      "content-operations-guide",
      "module-list",
      "sdk-methods",
      "sdk-call",
      "model-schema",
      "relation-schema",
    ],
    resources: [
      PROJECT_GUIDE_RESOURCE_URI,
      CONTENT_OPERATIONS_GUIDE_RESOURCE_URI,
      "singlepagestartup://modules",
    ],
    prompt: "solve-singlepagestartup-task",
  },
};

const authorExample = {
  method: "rbac.subject.createArticle",
  dryRun: true,
  props: {
    socialModuleProfileId: "<owned profile UUID>",
    data: {
      requestId: "<request UUID>",
      title: { ru: "Заголовок" },
      subtitle: {
        ru: JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Краткое описание" }],
            },
          ],
        }),
      },
      description: {
        ru: JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Вступление для всех читателей" },
              ],
            },
          ],
        }),
      },
    },
  },
};

export const CONTENT_OPERATIONS_GUIDE: IContentOperationsGuide = {
  protocol: [
    "READ",
    "IMPACT CHECK",
    "DRY-RUN",
    "COMMIT",
    "READ-BACK",
    "COMPARE",
  ],
  connectorInvariant:
    "Dry-run, commit, and read-back use the same MCP connector. Commit reuses the same write tool, selector, id, and data; only dryRun changes from true to false.",
  ambiguityRule:
    "An empty, truncated, malformed, timed-out, or otherwise unclear response is UNKNOWN. It does not prove success, failure, or connector unavailability. Read back through the original connector before retrying or reporting.",
  phases: [
    {
      phase: "READ",
      requirements: [
        "Read the schema and exact current record.",
        "For creates, search by the natural key before creating.",
        "Refine or ask when more than one plausible record matches.",
      ],
    },
    {
      phase: "IMPACT CHECK",
      requirements: [
        "Inspect relations that reference the target.",
        "Enumerate every linked record affected by a shared entity change.",
        "Obtain confirmation when actual impact is broader than the request.",
      ],
    },
    {
      phase: "DRY-RUN",
      requirements: [
        "Use dryRun: true for create and update. For delete or destroy, request its matching preview. Before restore, get the record with deleted set to only.",
        "Compare the validated selector, id, and data with the requested change.",
      ],
    },
    {
      phase: "COMMIT",
      requirements: [
        "Use the same connector and write tool.",
        "Reuse selector, id, and data from dry-run.",
        "Run a new dry-run if the payload changes.",
      ],
    },
    {
      phase: "READ-BACK",
      requirements: [
        "Read the affected id or page candidate through the original connector.",
        "For creates, read the returned id.",
        "After delete, get the id with deleted set to only and verify its deletedAt. After destroy, verify absence in both views.",
      ],
    },
    {
      phase: "COMPARE",
      requirements: [
        "Compare persisted values with expected values.",
        "Report VERIFIED only when they match exactly.",
      ],
    },
  ],
  statuses: [
    {
      status: "VERIFIED",
      meaning:
        "Read-back succeeded and persisted state matches the requested result exactly.",
    },
    {
      status: "NOT_APPLIED",
      meaning: "Read-back succeeded and proves the requested change is absent.",
    },
    {
      status: "UNKNOWN",
      meaning: "Read-back could not establish persisted state.",
    },
  ],
  operationFlows: [
    {
      operation: "sdk-call with a public server SDK method",
      steps: [
        "Look up the exact method with sdk-methods. For personal publishing call rbac.subject.articleWorkspace with props {} and dryRun false. Select an owned profile. Ask the user if several qualify. Check existing titles before writing. When continuing a previous attempt, load the matching draft by articleId and use rbac.subject.updateArticle.",
        "Create the draft header with rbac.subject.createArticle. Generate a fresh requestId UUID. The title is plain text. Subtitle is the summary. Description is a short public SEO introduction, including on paid articles. Use serialized TipTap JSON for subtitle, description and each text widget. Example:",
        JSON.stringify(authorExample),
        'Build the body separately. For every requested section call rbac.subject.createArticleWidget once with props {socialModuleProfileId, articleId, data:{orderIndex:0, visibility:"public", title:{ru:"Раздел"}, description:{ru:JSON.stringify({type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"Абзац"}]}]})}}}. Start at zero and increment orderIndex across text and media. Use visibility "private" only for restricted blocks. Never put body blocks, markers or sliders into the introduction.',
        'For a requested image call rbac.subject.uploadArticleFile with the same profile and article IDs and data:{file:{attachment:1},orderIndex:0,purpose:"material"}. Count only images from 1, skipping HTML. Use the returned privateFiles entry matching that upload position. For a carousel create its own widget with data:{visibility:"public",orderIndex:2,title:{},description:{},material:{kind:"slider",items:[{fileStorageModuleFileId:"<uploaded file UUID>"}]}}.',
        'To add an image to an existing text section, match its placementId and call rbac.subject.updateArticleWidget with data:{material:{kind:"media",items:[{fileStorageModuleFileId:"<uploaded file UUID>"}]}}. Omit title and description to keep both languages and links. Reuse an earlier upload when its ID is known for this article. For several photos use one media block with ordered items. Each item takes an optional localized description for its caption. When adding a photo, resubmit existing file IDs and captions in order along with the new item. Omit relationId. Verify files and text on the same placement.',
        "Read rbac.subject.socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind for the selected article and verify order, visibility and content. Use placementId to edit a block with updateArticleWidget or change only its audience with updateArticleWidgetVisibility. Use reorderArticleWidgets with all placement IDs. Use rbac.subject.updateArticle with data.status set to published only when asked and after all blocks are saved. Use status draft to take it offline. Check variant hidden for a draft, default for a public article, publication-with-private-content for mixed content. Pass slug and seo in the same updateArticle call. Use updateArticleCover and updateArticleAccessProducts for related records.",
        'For a link preview use rbac.subject.updateArticleCover. To reuse an image already in a public section, get its fileStorageModuleFileId from the article workspace and pass data:{fileStorageModuleFileId:"<file UUID>"} without inlineImages. This makes a separate public copy. Never write article file relations directly. Verify article.cover, article.seo and the original widget after saving. For a public URL verify the rendered metadata for the requested language with host.page.resolvePageSeo. Use the actual page path, e.g. props:{url:"/ru/blog/articles/<article.slug>"} for the standard Russian blog. Do not guess other paths or fetch the entire sitemap.',
        "Preview with dryRun true. Commit the same props with dryRun false. Read the result through rbac.subject.articleWorkspace with socialModuleProfileId and articleId, dryRun false. Compare the returned article. Never use model-record-create or author relation writes for a personal publication.",
      ],
    },
    {
      operation: "create",
      steps: [
        "schema",
        "uniqueness read",
        "impact check",
        "dry-run create",
        "commit create",
        "get returned id",
        "compare",
      ],
    },
    {
      operation: "update",
      steps: [
        "schema",
        "get",
        "impact check",
        "dry-run update",
        "commit update",
        "get",
        "compare",
      ],
    },
    {
      operation: "delete",
      steps: [
        "get",
        "impact check",
        "delete preview",
        "review record and relation context",
        "delete apply with exact confirmationToken",
        "get/find",
        "verify the id is absent from the active view and present with deleted set to only",
      ],
    },
    {
      operation: "restore",
      steps: [
        "get the deleted record with deleted set to only",
        "check impact and copy deletedAt",
        "restore by id and deletedAt",
        "get the active record and verify its fields and links",
      ],
    },
    {
      operation: "destroy",
      steps: [
        "get the deleted record and check dependencies",
        "request destroy preview and review permanent removal on this installation",
        "apply with confirm true, deletedAt and the exact destroy confirmationToken",
        "verify absence in both the active and deleted views",
      ],
    },
    {
      operation: "localized page field update",
      steps: [
        "page-preview",
        "select one candidate and capture externalSelector plus externalWidget.id",
        "model-schema",
        "model-record-get",
        "impact check",
        "merge the target locale into the complete current localized object",
        "model-record-update dry-run",
        "model-record-update commit with identical selector, id, and data",
        "model-record-get",
        "page-preview",
        "compare target and preserved locales",
      ],
    },
  ],
  reportFields: [
    "connector",
    "module and model/relation selector",
    "record or candidate id",
    "impact",
    "before value",
    "expected value",
    "read-back value",
    "VERIFIED, NOT_APPLIED, or UNKNOWN status",
  ],
  antiPatterns: [
    "Switching connector or tool namespace after dry-run.",
    "Using a generic tool router as a substitute for the selected connector.",
    "Blindly replaying a write after an ambiguous response.",
    "Reporting success from the commit response without read-back.",
    "Reporting connector failure from an unverified hypothesis.",
    "Changing shared data without enumerating linked records.",
    "Creating only part of the relations required for a page or business graph.",
  ],
};

export const MCP_SERVER_INSTRUCTIONS = [
  "You are connected to the SinglePageStartup runtime content and data MCP.",
  "Before the first SinglePageStartup operation for a task, call project-guide. Before any create, update, delete, restore or destroy operation, call content-operations-guide.",
  "For scoped operations find the exact method via sdk-methods and use sdk-call as the signed-in Subject. For direct CRUD use module-list and then model-schema or relation-schema.",
  "Models own entities. Relations are first-class records that own links. Visible page content requires the complete host.page -> host.pages-to-widgets -> host.widget -> host.widgets-to-external-widgets -> external widget graph.",
  "This MCP changes runtime data through apps/api and cannot edit source code. Behavior, UI, schema, middleware, or deployment tasks require a code-capable repository workflow.",
  "For every mutation use READ -> IMPACT CHECK -> DRY-RUN -> COMMIT through the same connector and write tool -> READ-BACK through that connector -> COMPARE.",
  "Ordinary reads exclude deleted records. Use deleted set to only for recovery. Delete keeps a record for restore. Destroy permanently removes it on this installation and requires its own preview.",
  "An ambiguous response means UNKNOWN. Do not retry before read-back and do not report success or connector unavailability without evidence.",
  "Before changing a shared entity, enumerate linked records and obtain confirmation when impact is broader than the request.",
].join("\n");

export function createSolveSpsTaskPrompt(task: string) {
  return [
    "Solve the following SinglePageStartup task using the connected SinglePageStartup MCP:",
    task,
    "",
    "Required procedure:",
    "1. Read project-guide and classify the request as runtime data/content work or source-code work.",
    "2. If it is source-code work, explain that MCP cannot edit code and identify the owning module/docs a code-capable agent must inspect.",
    "3. If it is data/content work, call module-list and the relevant model-schema or relation-schema.",
    "4. Resolve exact records and inspect relation/shared-entity impact.",
    "5. Before any mutation, read content-operations-guide and follow READ -> IMPACT CHECK -> DRY-RUN -> COMMIT -> READ-BACK -> COMPARE without changing connector namespaces.",
    "6. Read back persisted state and report VERIFIED, NOT_APPLIED, or UNKNOWN.",
  ].join("\n");
}

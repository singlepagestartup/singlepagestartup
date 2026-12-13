import { Tree } from "@nx/devkit";
import { RelationGeneratorSchema } from "./schema";
import { Coder } from "../../coder/Coder";
import pluralize from "pluralize";
import { formatGeneratorFiles } from "../format";
import { createPublicMarkdownRelation } from "../../utils/service-registries/markdown";
// import { IGeneratorProps as IModelFrontendComponentVariantGeneratorProps } from "../../coder/root/libs/modules/[module]/relations/[relation]/frontend/component/variants/[level]/[variant]/Coder";

// npx nx generate @sps/sps-generator-plugin:relation --action=create --left_model_name=widget --right_model_name=banner --module=social --dry-run
export async function relationGenerator(
  tree: Tree,
  options: RelationGeneratorSchema,
) {
  const moduleName = options.module;
  const leftModelName = options.left_model_name;
  const leftmoduleName = options.left_module_name;

  const rightModelName = options.right_model_name;
  const rightmoduleName = options.right_module_name;

  const name = pluralize(options.relation_name);

  // const relationAdminVariants: IModelFrontendComponentVariantGeneratorProps[] =
  //   [
  //     {
  //       name: "default",
  //       level: "sps-lite",
  //     },
  //     {
  //       template: "admin-form",
  //       name: "admin-form",
  //       level: "sps-lite",
  //     },
  //     {
  //       template: "admin-select-input",
  //       name: "admin-select-input",
  //       level: "sps-lite",
  //     },
  //     {
  //       template: "admin-table",
  //       name: "admin-table",
  //       level: "sps-lite",
  //     },
  //     {
  //       template: "admin-table-row",
  //       name: "admin-table-row",
  //       level: "sps-lite",
  //     },
  //   ];

  const coder = new Coder({
    tree,
    root: {
      libs: {
        modules: [
          {
            module: {
              name: moduleName,
              relations: [
                {
                  relation: {
                    name: name,
                    models: [
                      {
                        name: leftModelName,
                        module: leftmoduleName,
                      },
                      {
                        name: rightModelName,
                        module: rightmoduleName,
                      },
                    ],
                    frontend: {
                      component: {
                        variants: [
                          {
                            name: "default",
                            level: "singlepage",
                            template: "default",
                            path: "default",
                          },
                          {
                            name: "find",
                            level: "singlepage",
                            template: "find",
                            path: "find",
                          },
                          {
                            name: "admin-form",
                            level: "singlepage",
                            template: "admin-form",
                            path: "admin/form",
                          },
                          {
                            name: "admin-table",
                            level: "singlepage",
                            template: "admin-table",
                            path: "admin/table",
                          },
                          {
                            name: "admin-table-row",
                            level: "singlepage",
                            template: "admin-table-row",
                            path: "admin/table-row",
                          },
                          {
                            name: "admin-select-input",
                            level: "singlepage",
                            template: "admin-select-input",
                            path: "admin/select-input",
                          },
                          {
                            name: "admin-v2-table-row",
                            level: "singlepage",
                            template: "admin-v2-table-row",
                            path: "admin-v2/table-row",
                          },
                          {
                            name: "admin-v2-table",
                            level: "singlepage",
                            template: "admin-v2-table",
                            path: "admin-v2/table",
                          },
                          {
                            name: "admin-v2-select-input",
                            level: "singlepage",
                            template: "admin-v2-select-input",
                            path: "admin-v2/select-input",
                          },
                          {
                            name: "admin-v2-form",
                            level: "singlepage",
                            template: "admin-v2-form",
                            path: "admin-v2/form",
                          },
                        ],
                      },
                    },
                  },
                },
              ],
            },
          },
        ],
      },
    },
  });

  if (options.action === "remove") {
    const relations =
      coder.project.root.project.libs.project.modules[0].project.module.project
        .relations;

    if (relations) {
      for (const relation of relations) {
        await relation.project.relation.remove();
      }
    }
  } else {
    if (options.publicMarkdown) {
      createPublicMarkdownRelation(tree, {
        module: moduleName,
        name,
        left: { module: leftmoduleName, name: leftModelName },
        right: { module: rightmoduleName, name: rightModelName },
      });
    }
    const relations =
      coder.project.root.project.libs.project.modules[0].project.module.project
        .relations;

    if (relations) {
      for (const relation of relations) {
        await relation.project.relation.create();
      }
    }
  }

  await formatGeneratorFiles(tree);
}

export default relationGenerator;

import { FrontendComponentVariantGeneratorSchema } from "./schema";
import { Coder } from "../../coder/Coder";
import { Tree } from "@nx/devkit";
import pluralize from "pluralize";
import ts from "typescript";
import { formatGeneratorFiles } from "../format";
import { util as getRelationModelNames } from "../../coder/utils/get-relation-model-names";

interface IRelationModel {
  name: string;
  module: string;
}

// npx nx generate @sps/sps-generator-plugin:frontend-component-variant find --level=singlepage --module=rbac --type=model --action=create --path=find --template=find --entity=widget --no-interactive --dry-run
export async function frontendComponentVariantGenerator(
  tree: Tree,
  options: FrontendComponentVariantGeneratorSchema,
) {
  const name = options.name;
  const level = options.level;
  const entityName = options.entity;
  const moduleName = options.module;
  const path = options.path;
  const template = options.template || "default";

  if (options.type === "model") {
    const coder = new Coder({
      tree,
      root: {
        libs: {
          modules: [
            {
              module: {
                name: moduleName,
                models: [
                  {
                    model: {
                      name: entityName,
                      frontend: {
                        component: {
                          variants: [
                            {
                              name,
                              level,
                              template,
                              path,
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
      await coder.project.root.project.libs.project.modules[0].project.module.project.models[0].project.model.project.frontend.project.component.removeVariant(
        {
          name,
          level,
          template: template || "default",
          path,
        },
      );
    } else {
      await coder.project.root.project.libs.project.modules[0].project.module.project.models[0].project.model.project.frontend.project.component.createVariant(
        {
          name,
          level,
          template: template || "default",
          path,
        },
      );
    }
  } else if (options.type === "relation") {
    const relationModels = resolveRelationModels({
      tree,
      moduleName,
      relationName: entityName,
      options,
    });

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
                      name: entityName,
                      models: relationModels,
                      frontend: {
                        component: {
                          variants: [
                            {
                              name,
                              level,
                              template,
                              path,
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

    const component =
      coder.project.root.project.libs.project.modules[0].project.module.project
        .relations[0].project.relation.project.frontend.project.component;

    if (options.action === "remove") {
      await component.removeVariant({
        name,
        level,
        template: template || "default",
        path,
      });
    } else {
      await component.createVariant({
        name,
        level,
        template: template || "default",
        path,
      });
    }
  }

  await formatGeneratorFiles(tree);
}

export default frontendComponentVariantGenerator;

function resolveRelationModels(props: {
  tree: Tree;
  moduleName: string;
  relationName: string;
  options: FrontendComponentVariantGeneratorSchema;
}): IRelationModel[] {
  const explicitModels = getExplicitRelationModels(props.options);

  if (explicitModels) {
    return explicitModels;
  }

  const lib = `libs/modules/${props.moduleName}/relations/${props.relationName}/backend/repository/database/src/lib`;
  const { imports, tables, references } = readRelationModels(props.tree, lib);
  const candidates =
    references.length >= 2
      ? references
      : tables.length >= 2
        ? tables
        : imports;
  const endpointName = (model: IRelationModel) =>
    getRelationModelNames({
      ownerModule: props.moduleName,
      ...model,
    }).kebabCased.pluralized;
  for (const left of candidates) {
    const right = candidates.find(
      (model) =>
        `${endpointName(left)}-to-${endpointName(model)}` ===
        props.relationName,
    );
    if (right) {
      return [left, right];
    }
  }
  if (candidates.length >= 2) {
    return candidates.slice(0, 2);
  }

  return inferRelationModelsFromName({
    moduleName: props.moduleName,
    relationName: props.relationName,
  });
}

function readRelationModels(tree: Tree, lib: string) {
  const imports: IRelationModel[] = [];
  const tables: IRelationModel[] = [];
  const references: IRelationModel[] = [];
  for (const file of ["fields/singlepage.ts", "schema.ts"]) {
    const path = `${lib}/${file}`;
    const source = tree.read(path, "utf8");
    if (source === null) {
      continue;
    }
    const aliases = new Map<string, IRelationModel>();
    const parsed = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
    for (const statement of parsed.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier)
      ) {
        continue;
      }
      const match = statement.moduleSpecifier.text.match(
        /^@sps\/([^/]+)\/models\/([^/]+)\/backend\/repository\/database(?:\/.*)?$/,
      );
      if (!match) {
        continue;
      }
      const [, module, name] = match;
      const model = { module, name };
      imports.push(model);
      const clause = statement.importClause;
      const bindings = clause?.namedBindings;
      if (!clause?.isTypeOnly && bindings && ts.isNamedImports(bindings)) {
        const table = bindings.elements.find(
          (entry) =>
            !entry.isTypeOnly &&
            (entry.propertyName ?? entry.name).text === "Table",
        );
        if (table) {
          aliases.set(table.name.text, model);
          tables.push(model);
        }
      }
    }
    function collectReferences(node: ts.Node) {
      const alias = readReferenceAlias(node);
      const model = alias && aliases.get(alias);
      if (model) {
        references.push(model);
      }
      ts.forEachChild(node, collectReferences);
    }
    collectReferences(parsed);
  }
  return { imports, tables, references };
}

function readReferenceAlias(node: ts.Node): string | undefined {
  if (
    !ts.isCallExpression(node) ||
    !ts.isPropertyAccessExpression(node.expression)
  ) {
    return undefined;
  }
  const [argument] = node.arguments;
  if (!argument) {
    return undefined;
  }
  const method = node.expression.name.text;
  let target: ts.Node | undefined;
  if (method === "references" && ts.isArrowFunction(argument)) {
    target = argument.body;
  } else if (method === "foreignKey" && ts.isObjectLiteralExpression(argument)) {
    const columns = argument.properties.find(
      (property): property is ts.PropertyAssignment =>
        ts.isPropertyAssignment(property) &&
        (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
        property.name.text === "foreignColumns",
    );
    if (columns && ts.isArrayLiteralExpression(columns.initializer)) {
      [target] = columns.initializer.elements;
    }
  }
  if (
    target &&
    ts.isPropertyAccessExpression(target) &&
    target.name.text === "id" &&
    ts.isIdentifier(target.expression)
  ) {
    return target.expression.text;
  }
  return undefined;
}

function getExplicitRelationModels(
  options: FrontendComponentVariantGeneratorSchema,
): IRelationModel[] | null {
  if (
    !options.left_model_name ||
    !options.right_model_name ||
    !options.left_module_name ||
    !options.right_module_name
  ) {
    return null;
  }

  return [
    {
      name: options.left_model_name,
      module: options.left_module_name,
    },
    {
      name: options.right_model_name,
      module: options.right_module_name,
    },
  ];
}

function inferRelationModelsFromName(props: {
  moduleName: string;
  relationName: string;
}): IRelationModel[] {
  const [leftModelPluralized, ...rightModelNameParts] =
    props.relationName.split("-to-");
  const rightModelPluralized = rightModelNameParts.join("-to-");

  if (!leftModelPluralized || !rightModelPluralized) {
    throw new Error(
      `Cannot infer relation models from relation name "${props.relationName}". Provide left/right model and module overrides.`,
    );
  }

  return [
    inferRelationModelFromNamePart({
      moduleName: props.moduleName,
      namePart: leftModelPluralized,
    }),
    inferRelationModelFromNamePart({
      moduleName: props.moduleName,
      namePart: rightModelPluralized,
    }),
  ];
}

function inferRelationModelFromNamePart(props: {
  moduleName: string;
  namePart: string;
}): IRelationModel {
  const moduleMarker = "-module-";

  if (props.namePart.includes(moduleMarker)) {
    const [moduleName, modelNamePluralized] =
      props.namePart.split(moduleMarker);

    return {
      module: moduleName,
      name: pluralize.singular(modelNamePluralized),
    };
  }

  return {
    module: props.moduleName,
    name: pluralize.singular(props.namePart),
  };
}

export interface MarkdownVariantGeneratorSchema {
  name: string;
  module: string;
  entity: string;
  type: "model" | "relation";
  level?: "singlepage" | "startup";
  inherit?: string;
}

export interface ModelGeneratorSchema {
  name: string;
  action: "create" | "remove";
  module: string;
  publicMarkdown?: boolean;
}

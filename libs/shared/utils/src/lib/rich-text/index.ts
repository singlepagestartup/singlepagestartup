interface IEditorNode {
  type?: string;
  text?: string;
  content?: IEditorNode[];
}

function readNode(node: IEditorNode): string {
  if (!node || typeof node !== "object") return "";
  if (typeof node.text === "string") return node.text;
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";

  const separatesBlocks =
    node.type === "doc" ||
    node.type === "bulletList" ||
    node.type === "orderedList" ||
    node.type === "listItem" ||
    node.type === "blockquote";
  return node.content.map(readNode).join(separatesBlocks ? "\n" : "");
}

/** Extract the text of a stored editor document. Leave ordinary text intact. */
export function richTextToPlainText(value?: string | null): string {
  if (!value) return "";
  if (!value.trimStart().startsWith("{")) return value;

  try {
    const document: IEditorNode = JSON.parse(value);
    if (document?.type === "doc") return readNode(document).trim();
  } catch {
    // A plain-text value can start with a brace.
  }

  return value;
}

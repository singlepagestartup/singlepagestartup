import { richTextToPlainText as readEditorDocument } from "@sps/shared-utils";

/** Read plain text from stored editor JSON without rendering its HTML. */
export function richTextToPlainText(value?: string | null): string {
  return readEditorDocument(value).trim();
}

import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as File } from "../../index";
import { FilesProvider } from "./Files";
import { readProjectFiles } from "./utils";
import {
  aiChatAttachmentFixture,
  aiChatSourceFixture,
} from "../../../../social/profile/singlepage/scope/ai-chat/project/fixtures";
import {
  moveThreadAttachment,
  reorderThreadAttachment,
  appendThreadExchange,
} from "../../../../social/thread/singlepage/id/ai-chat/state";

import { knowledgeAgent } from "../../../../social/profile/singlepage/agent/id/ai-chat";
function renderAttachments(
  props: { initialExpanded?: boolean; pendingFileId?: string } = {},
) {
  const files = aiChatAttachmentFixture();
  return renderToStaticMarkup(
    <FilesProvider
      initialFiles={[
        ...files,
        { ...files[0], id: "foreign", name: "Another section.jpg" },
      ]}
    >
      <File
        variant="list-attachments-ai-chat"
        section="Brief"
        fileIds={files.map((file) => file.id)}
        onAttach={() => undefined}
        onRemove={() => undefined}
        {...props}
      />
    </FilesProvider>,
  );
}
test("Knowledge files keep their count and original links while initially showing two cards", () => {
  const html = renderAttachments();
  const gallery =
    html.match(/<ul\b[^>]*aria-label="Файлы базы знаний"[^>]*>[\s\S]*?<\/ul>/)?.[0] ?? "";
  const links = [...gallery.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag);
  expect(html).toContain("Файлы · 13");
  expect(links).toHaveLength(2);
  for (const file of aiChatAttachmentFixture().slice(0, 2)) {
    const link = links.find((tag) =>
      tag.includes(`aria-label="Открыть ${file.name}"`),
    );
    expect(link).toContain(`href="${file.fileUrl}"`);
    expect(link).toContain('target="_blank"');
  }
  expect(html).toContain("Показать ещё");
  expect(gallery).not.toContain("Another section.jpg");
  expect(gallery).not.toContain("Заметки об аудитории.md");
});
test("expanded Knowledge exposes every linked file with a collapse control", () => {
  const html = renderAttachments({ initialExpanded: true });
  const gallery =
    html.match(/<ul\b[^>]*aria-label="Файлы базы знаний"[^>]*>[\s\S]*?<\/ul>/)?.[0] ?? "";
  const names = [...gallery.matchAll(/<a\b[^>]*aria-label="Открыть ([^"]+)"/g)].map(
    ([, name]) => name,
  );
  expect(names.sort()).toEqual(
    aiChatAttachmentFixture().map((file) => file.name).sort(),
  );
  expect(html).toMatch(/<button\b[^>]*aria-expanded="true"[^>]*>Свернуть<\/button>/);
});
test("unlinking state disables only the selected Knowledge file", () => {
  const [selected, other] = aiChatAttachmentFixture();
  const html = renderAttachments({ pendingFileId: selected.id });
  const cards = [...html.matchAll(/<li\b[^>]*aria-label="Вложение ([^"]+)"[^>]*>[\s\S]*?<\/li>/g)];
  expect(cards.map(([, name]) => name)).toEqual([selected.name, other.name]);
  for (const [card, name] of cards) {
    const button = [...card.matchAll(/<button\b[^>]*>/g)]
      .map(([tag]) => tag)
      .find((tag) => tag.includes(`aria-label="Удалить ${name} из знаний"`));
    expect(button).toBeDefined();
    expect(button?.includes('disabled=""')).toBe(name === selected.name);
    expect(card.includes("Удаляем…")).toBe(name === selected.name);
  }
});
test("attachment movement preserves input and submission order in both message galleries", () => {
  const ids = ["a", "b", "c", "d"];
  expect(moveThreadAttachment(ids, "a", -1)).toBe(ids);
  expect(reorderThreadAttachment(ids, "foreign", "b")).toBe(ids);
  const reordered = reorderThreadAttachment(
    moveThreadAttachment(ids, "a", 1),
    "d",
    "b",
  );
  expect(reordered).toEqual(["d", "b", "a", "c"]);
  expect(ids).toEqual(["a", "b", "c", "d"]);
  const files = reordered.map((id) => ({
    id,
    name: `${id}.txt`,
    size: 1,
    text: id,
  }));
  const exchange = appendThreadExchange([], {
    ids: { user: "user", assistant: "proposal" },
    text: "",
    documentName: "Brief.md",
    source: aiChatSourceFixture().source,
    files,
    sourceFiles: [],
    workingOn: "whole",
    agent: knowledgeAgent,
  });
  expect(
    exchange.map((message) => message.files?.map((file) => file.id)),
  ).toEqual([reordered, reordered]);
});
test("new selections reject SVG and executable files before retaining attachments", async () => {
  await expect(
    readProjectFiles(
      [
        new globalThis.File(["notes"], "Notes.md"),
        new globalThis.File(["<svg/>"], "Reference.svg"),
      ],
      "test",
    ),
  ).rejects.toThrow("Unsupported files: Reference.svg");
  await expect(
    readProjectFiles([new globalThis.File(["bytes"], "Program.exe")], "test"),
  ).rejects.toThrow("Allowed formats");
  await expect(
    readProjectFiles(
      [new globalThis.File(["text"], "Image.jpg", { type: "text/plain" })],
      "test",
    ),
  ).rejects.toThrow("Unsupported files: Image.jpg");
  const [file] = await readProjectFiles(
    [new globalThis.File(["notes"], "Notes.md", { type: "text/markdown" })],
    "test",
  );
  expect(file.text).toBe("notes");
  URL.revokeObjectURL(file.fileUrl!);
});

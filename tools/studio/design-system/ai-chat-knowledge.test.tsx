import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { IProjectFile } from "../../../apps/studio/modules/social/profile/singlepage/scope/ai-chat/project/state";
import { SourceProvider } from "../../../apps/studio/modules/knowledge/source/singlepage/id/ai-chat/Source";
import { FilesProvider } from "../../../apps/studio/modules/file-storage/file/singlepage/list-attachments-ai-chat/Files";
import { Component as SourceSection } from "../../../apps/studio/modules/knowledge/source/singlepage/id/ai-chat/index";
const files: IProjectFile[] = [
  {
    id: "a",
    name: "Workshop notes.txt",
    text: "Six places per workshop.",
    size: 24,
    mimeType: "text/plain",
    fileUrl: "/notes.txt",
  },
  {
    id: "b",
    name: "Audience.txt",
    text: "First-time potters.",
    size: 18,
    mimeType: "text/plain",
    fileUrl: "/audience.txt",
  },
];

test("Source variant renders multiple scoped Files and excludes another section's attachment", () => {
  const data = {
    id: "pottery:brief:Project and products",
    slug: "project-and-products",
    variant: "overview-ai-chat",
    title: "Project and products",
    content:
      "## Контекст пользователя\n<!-- knowledge:user -->\nNotes\n<!-- /knowledge:user -->\n\n## Сведения из материалов\nОписание для справки",
  };
  const html = renderToStaticMarkup(
    <FilesProvider
      initialFiles={[
        ...files,
        {
          id: "foreign",
          name: "Foreign material.txt",
          text: "Other source",
          size: 10,
          fileUrl: "/foreign.txt",
        },
      ]}
    >
      <SourceProvider
        profileId="pottery"
        initialSource={data}
        initialFileIds={files.map((file) => file.id)}
      >
        <SourceSection />
      </SourceProvider>
    </FilesProvider>,
  );
  expect(html).toContain(">Project and products<");
  expect(html).toContain(">Notes<");
  expect(html).toContain(">Workshop notes.txt<");
  expect(html).toContain(">Audience.txt<");
  expect(html).toContain('href="/notes.txt"');
  expect(html).toContain('href="/audience.txt"');
  expect(html).toContain("Файлы · 2");
  expect(html).toContain("Изученные материалы");
  expect(html).toContain("Описание для справки");
  expect(html).not.toContain("Foreign material.txt");
  expect(html).not.toContain("Generated files");
  expect(html).not.toContain("References ·");
  expect(html).not.toContain("Approve file");
  expect(html).toContain(">Загрузить файлы</button>");
});

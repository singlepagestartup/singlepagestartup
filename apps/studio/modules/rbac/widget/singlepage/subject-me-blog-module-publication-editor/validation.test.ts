import { expect, test } from "bun:test";
import { hasBody, hasSection } from "./validation";

test("the editor distinguishes empty paragraphs, text and photos in stored HTML and Tiptap documents", () => {
  expect(hasBody("<p> &nbsp; </p>")).toBe(false);
  expect(hasBody({ type: "doc", content: [{ type: "paragraph" }] })).toBe(
    false,
  );
  expect(
    hasBody({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Первый абзац" }],
        },
      ],
    }),
  ).toBe(true);
  expect(
    hasBody({
      type: "doc",
      content: [{ type: "image", attrs: { src: "cover.jpg" } }],
    }),
  ).toBe(true);
  expect(hasBody('<img src="photo.jpg">')).toBe(true);
});

test("blank and deleted sections do not unlock paid publication", () => {
  const section = {
    id: "example",
    kind: "text" as const,
    title: "",
    summary: "",
    body: "<p></p>",
    items: [" "],
  };
  expect(hasSection(section)).toBe(false);
  expect(hasSection({ ...section, body: "<p>Text</p>" })).toBe(true);
  expect(hasSection({ ...section, body: "<p>Text</p>", removed: true })).toBe(
    false,
  );
});

test("only article text or media count in stored markup", () => {
  expect(
    hasBody('<p title="a > b">&#160;</p><!-- <img src="draft.jpg"> -->'),
  ).toBe(false);
  expect(hasBody("<script>draft</script><style>p { color: red }</style>")).toBe(
    false,
  );
  expect(hasBody("<template><video></video></template>")).toBe(false);
  expect(hasBody("<p>2 &lt; 3</p>")).toBe(true);
  expect(hasBody("<template>hidden</template><video controls></video>")).toBe(
    true,
  );
});

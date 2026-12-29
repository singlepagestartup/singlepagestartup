/**
 * BDD Suite: Rich text across editor sessions.
 * Given: saved text from the CMS or an article with several kinds of blocks.
 * When: a reader opens the text or the author edits it again.
 * Then: the structure and whitespace survive without exposing raw JSON.
 */
import {
  getRichTextEditorValue,
  getRichTextMarkdown,
  getRichTextPlainText,
  readPublicationBlocks,
  serializePublicationBlocks,
} from "./index";
const text = (value: string) => ({ type: "text", text: value });
it("keeps editable CMS headings and paragraphs readable in a local Markdown document", () => {
  const saved = JSON.stringify({
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [text("Competitors")] },
      { type: "paragraph", content: [text("Not known yet.")] },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [{ type: "paragraph", content: [text("Add a link")] }],
          },
        ],
      },
    ],
  });
  expect(getRichTextMarkdown(saved)).toBe(
    "## Competitors\n\nNot known yet.\n\n- Add a link",
  );
  expect(getRichTextPlainText(saved)).toBe(
    "Competitors\n\nNot known yet.\n\nAdd a link",
  );
  expect(getRichTextMarkdown("## Existing notes")).toBe("## Existing notes");
});

it.each(['["API","SDK"]', '{"product":"SPS"}'])(
  "opens %s as literal text in the editor",
  (saved) => {
    expect(JSON.parse(getRichTextEditorValue(saved))).toEqual({
      type: "doc",
      content: [{ type: "paragraph", content: [text(saved)] }],
    });
  },
);

it("opens saved nodes and node arrays in an editable document", () => {
  const heading = {
    type: "heading",
    attrs: { level: 2 },
    content: [text("Start")],
  };
  const markedText = { ...text("Set up"), marks: [{ type: "bold" }] };

  expect(JSON.parse(getRichTextEditorValue(JSON.stringify(heading)))).toEqual({
    type: "doc",
    content: [heading],
  });
  expect(
    JSON.parse(getRichTextEditorValue(JSON.stringify([heading, markedText]))),
  ).toEqual({
    type: "doc",
    content: [heading, { type: "paragraph", content: [markedText] }],
  });
});

it("opens older articles as continuous text without crossing dividers, media or restricted material", () => {
  const heading = {
    type: "heading",
    attrs: { level: 3 },
    content: [text("Chapter")],
  };
  const paragraph = { type: "paragraph", content: [text("Details")] };
  const blank = { type: "paragraph" };
  const list = {
    type: "bulletList",
    content: [{ type: "listItem", content: [paragraph] }],
  };
  const divider = { type: "horizontalRule" };
  const photo = { type: "image", attrs: { src: "photo.webp" } };
  const restricted = { type: "protectedBlock", attrs: { orderIndex: 2 } };
  const content = [
    heading,
    paragraph,
    blank,
    blank,
    list,
    divider,
    paragraph,
    photo,
    restricted,
    paragraph,
  ];
  const saved = JSON.stringify({ type: "doc", content });
  const groups = readPublicationBlocks(saved);
  expect(groups).toEqual([
    [heading, paragraph, blank, blank, list],
    [divider],
    [paragraph],
    [photo],
    [restricted],
    [paragraph],
  ]);
  expect(JSON.parse(serializePublicationBlocks(groups))).toEqual(
    JSON.parse(saved),
  );
  expect(readPublicationBlocks("One\n\nTwo")).toEqual([
    [
      { type: "paragraph", content: [text("One")] },
      blank,
      { type: "paragraph", content: [text("Two")] },
    ],
  ]);
});

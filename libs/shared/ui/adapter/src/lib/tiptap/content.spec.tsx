/**
 * BDD Suite: read-only rich text is available before hydration.
 * Given: persisted TipTap JSON or legacy plain text.
 * When: the public TipTap view renders on the server or mounts in a browser.
 * Then: semantic content is present immediately, unsafe links are inert, and copy works.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TipTap, TipTapContent } from "@sps/ui-adapter/tiptap";

const mockLoadEditor = jest.fn();
jest.mock("./editor", () => {
  mockLoadEditor();
  return {};
});
jest.mock("sonner", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...values: Array<string | undefined>) =>
    values.filter(Boolean).join(" "),
}));

function markup(value: string | object) {
  return renderToStaticMarkup(
    <TipTap
      value={typeof value === "string" ? value : JSON.stringify(value)}
    />,
  );
}

describe("server-rendered rich text", () => {
  it("shows a caption and opens external article links safely even for older pasted content", () => {
    const link = (href: string) => ({
      type: "text",
      text: "Read",
      marks: [{ type: "link", attrs: { href, target: "_self" } }],
    });
    const html = renderToStaticMarkup(
      <TipTapContent
        typography="article"
        value={{
          type: "doc",
          content: [
            {
              type: "image",
              attrs: {
                src: "/public/file-storage/dynamic/publication-images/72b31919-637c-4a46-824c-c9f0873201d5.webp",
                alt: "Photo credit",
              },
            },
            {
              type: "paragraph",
              content: [
                link("https://example.org/post"),
                link("/blog"),
                link("javascript:alert(1)"),
              ],
            },
          ],
        }}
      />,
    );
    expect(html).toMatch(/<figcaption[^>]*>Photo credit<\/figcaption>/);
    expect(html).toContain(
      'href="https://example.org/post" target="_blank" rel="noopener noreferrer nofollow"',
    );
    expect(html).toContain('href="/blog">Read</a>');
    expect(html).not.toContain("javascript:");
  });
  it("preserves the shadcn read-only entry points without loading the editor", () => {
    const legacy = jest.requireActual("@sps/shared-ui-shadcn");
    expect(legacy.Button).toBe(
      jest.requireActual("@sps/shared-ui-shadcn/button").Button,
    );
    expect(legacy.TipTap).toBe(TipTap);
    expect(jest.requireActual("@sps/shared-ui-shadcn/tiptap/view").TipTap).toBe(
      TipTap,
    );
    expect(
      jest.requireActual("@sps/shared-ui-shadcn/tiptap/content").TipTapContent,
    ).toBe(TipTapContent);
    expect(mockLoadEditor).not.toHaveBeenCalled();
  });

  it("renders headings, formatting, lists, links, code and breaks without loading the editor", () => {
    const html = markup({
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Article heading" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Article body",
              marks: [{ type: "bold" }, { type: "italic" }],
            },
            { type: "hardBreak" },
            {
              type: "text",
              text: "Read more",
              marks: [
                {
                  type: "link",
                  attrs: {
                    href: "/ru/blog",
                    target: "_blank",
                    rel: "nofollow",
                  },
                },
              ],
            },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Item" }],
                },
              ],
            },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Third" }],
                },
              ],
            },
          ],
        },
        {
          type: "blockquote",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Quote" }] },
          ],
        },
        {
          type: "codeBlock",
          attrs: { language: "js" },
          content: [{ type: "text", text: "a < b" }],
        },
        { type: "horizontalRule" },
      ],
    });

    expect(html).toContain("<h2>Article heading</h2>");
    expect(html).toContain("<em><strong>Article body</strong></em><br/>");
    expect(html).toContain(
      '<a href="/ru/blog" target="_blank" rel="nofollow noopener noreferrer">Read more</a>',
    );
    expect(html).toContain("<ul><li><p>Item</p></li></ul>");
    expect(html).toContain('<ol start="3"><li><p>Third</p></li></ol>');
    expect(html).toContain("<blockquote><p>Quote</p></blockquote>");
    expect(html).toContain(
      '<pre><code class="language-js">a &lt; b</code></pre>',
    );
    expect(html).toContain("<hr/>");
    expect(mockLoadEditor).not.toHaveBeenCalled();
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,test",
    "vbscript:msgbox(1)",
    "java\nscript:alert(1)",
  ])("renders link text without a clickable unsafe %s URL", (href) => {
    const html = markup({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Visible text",
              marks: [{ type: "link", attrs: { href } }],
            },
          ],
        },
      ],
    });
    expect(html).toContain("<p>Visible text</p>");
    expect(html).not.toContain("<a ");
  });

  it.each([
    "https://example.com/article",
    "mailto:author@example.com",
    "tel:+12345",
    "#section",
    "../article",
  ])("retains safe %s links", (href) => {
    const html = markup({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Link",
              marks: [{ type: "link", attrs: { href } }],
            },
          ],
        },
      ],
    });
    expect(html).toContain(`href="${href}"`);
  });

  it("escapes persisted markup and preserves plain text and malformed JSON", () => {
    expect(markup("<script>alert(1)</script>")).toContain(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
    expect(markup("{invalid json")).toContain("<p>{invalid json</p>");
    expect(markup("42")).toContain("<p>42</p>");
    expect(
      markup({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: '<img src=x onerror="alert(1)">' }],
          },
        ],
      }),
    ).not.toContain("<img");
  });

  it.each(['["API","SDK"]', '{"product":"SPS"}'])(
    "keeps %s as literal text",
    (saved) => {
      expect(markup(saved)).toContain(
        `<p>${saved.replaceAll('"', "&quot;")}</p>`,
      );
    },
  );

  it("renders a serialized node or array of nodes", () => {
    const first = {
      type: "paragraph",
      content: [{ type: "text", text: "First" }],
    };
    const second = {
      type: "paragraph",
      content: [{ type: "text", text: "Second" }],
    };

    expect(markup(first)).toContain("<p>First</p>");
    expect(markup([first, second])).toContain("<p>First</p><p>Second</p>");
  });

  it("renders parsed documents, keeps children of unknown nodes and ignores arbitrary attributes", () => {
    const html = renderToStaticMarkup(
      <TipTapContent
        value={{
          type: "doc",
          content: [
            {
              type: "custom",
              attrs: { onclick: "alert(1)" },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Preserved" }],
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(html).toContain("<p>Preserved</p>");
    expect(html).not.toContain("onclick");
  });

  it("renders the copy button before hydration", () => {
    const value = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "copyButton", attrs: { text: "Saved copy value" } },
          ],
        },
      ],
    };
    expect(markup(value)).toContain('aria-label="Copy text"');
  });

  it("places the selected photo carousel between paragraphs and omits unavailable placements", () => {
    const value = JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Before" }] },
        { type: "slider", attrs: { orderIndex: 1 } },
        {
          type: "slider",
          attrs: { orderIndex: 2, photos: ["https://example.test/hidden.jpg"] },
        },
        { type: "paragraph", content: [{ type: "text", text: "After" }] },
      ],
    });
    const html = renderToStaticMarkup(
      <TipTap
        value={value}
        sliders={{
          0: <span>Another language</span>,
          1: <span>Visible gallery</span>,
        }}
      />,
    );
    expect(html).toContain(
      "<p>Before</p><span>Visible gallery</span><p>After</p>",
    );
    expect(html).not.toContain("Another language");
    expect(html).not.toContain("hidden.jpg");
  });

  it("plays only canonical public videos and never embeds a draft, private URL or remote player", () => {
    const uuid = "72b31919-637c-4a46-824c-c9f0873201d5";
    const path = `/public/file-storage/dynamic/publication-videos/${uuid}`;
    const html = markup({
      type: "doc",
      content: [
        `${path}.mp4`,
        `${path}.webm`,
        `draft:${uuid}`,
        `https://example.com${path}.mp4`,
        `/api/private-media/files/${uuid}`,
        `${path}.mp4?download`,
        `${path}.html`,
      ].map((src) => ({ type: "video", attrs: { src } })),
    });
    expect(html.match(/<video\b/g)).toHaveLength(2);
    expect(html).toContain(`${path}.mp4`);
    expect(html).toContain(`${path}.webm`);
    expect(html).not.toContain("autoplay");
  });

  it("renders only stored publication photo paths before hydration", () => {
    const uuid = "72b31919-637c-4a46-824c-c9f0873201d5";
    const stored = `/public/file-storage/dynamic/publication-images/${uuid}.webp`;
    const html = markup({
      type: "doc",
      content: [
        stored,
        `draft:${uuid}`,
        `https://example.com${stored}`,
        `//example.com${stored}`,
        `${stored}?url=elsewhere`,
        stored.replace("publication-images/", "publication-images/../"),
        "data:image/svg+xml,<svg/>",
      ].map((src) => ({ type: "image", attrs: { src, alt: "The workspace" } })),
    });

    expect(html.match(/<img\b/g)).toHaveLength(1);
    expect(html).toContain(stored);
    expect(html).toContain('alt="The workspace"');
  });

  it("preserves block and inline markup with inherited text styling", () => {
    const html = renderToStaticMarkup(
      <TipTapContent
        typography="inherit"
        className="text-xs uppercase"
        value={{
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "Subtitle",
                  marks: [{ type: "bold" }, { type: "underline" }],
                },
              ],
            },
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Item" }],
                    },
                  ],
                },
              ],
            },
          ],
        }}
      />,
    );

    expect(html).toContain("text-xs uppercase");
    expect(html).not.toContain("prose");
    expect(html).toContain("<p><u><strong>Subtitle</strong></u></p>");
    expect(html).toContain("<ul><li><p>Item</p></li></ul>");
  });
});

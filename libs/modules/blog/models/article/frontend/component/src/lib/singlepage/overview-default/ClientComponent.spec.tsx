/** @jest-environment jsdom */
/**
 * BDD Scenario: Readers can link directly to public article sections.
 * Given a heading with an existing anchor, one without an ID and a private section
 * When the article displays its contents
 * Then each public link targets its heading and the private section stays out of the list.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ArticleOverview } from "@sps/blog/models/article/frontend/component";

// The package also exports a variant registry with server-only readers.
jest.mock("../../variants", () => ({ variants: {} }));

it("links to public headings and preserves existing anchors", () => {
  render(
    <ArticleOverview
      variant="overview-default"
      language="en"
      articleId="guide"
      title="Guide"
      categories={<a href="/en/blog/categories/design">Design</a>}
      media={null}
      body={<h2 id="intro">Introduction</h2>}
      publicContent={
        <>
          <h3>Example</h3>
          <div data-article-reader="">
            <h2>Subscribers only</h2>
          </div>
        </>
      }
    />,
  );
  const header = screen
    .getByRole("heading", { name: "Guide" })
    .closest("header")!;
  expect(
    within(header)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual(["Design"]);
  const contents = within(
    screen.getByRole("navigation", { name: "In this guide" }),
  );
  expect(contents.queryByText("Subscribers only")).toBeNull();
  expect(
    contents.getByRole("link", { name: "Introduction" }).getAttribute("href"),
  ).toBe("#intro");
  const example = contents.getByRole("link", { name: "Example" });
  fireEvent.click(example);
  expect(document.querySelector(example.getAttribute("href")!)).toBe(
    screen.getByRole("heading", { name: "Example" }),
  );
});

it("places the cover after the summary and credits the author after the article, before comments", () => {
  render(
    <ArticleOverview
      variant="overview-default"
      language="en"
      articleId="guide"
      title="Guide"
      categories={null}
      subtitle={<p>Summary</p>}
      media={<img src="/cover.jpg" alt="Cover" />}
      body={<p>Opening</p>}
      content={<p>Last section</p>}
      author={<a href="/writer">Writer</a>}
      dateTime="2026-12-26T10:00:00Z"
      dateLabel="Dec 26, 2026"
      commentsContent={<p>Comments</p>}
    />,
  );
  const sequence = [
    screen.getByText("Summary"),
    screen.getByRole("img", { name: "Cover" }),
    screen.getByText("Opening"),
    screen.getByText("Last section"),
    screen.getByRole("link", { name: "Writer" }),
    screen.getByText("Dec 26, 2026"),
    screen.getByText("Comments"),
  ];
  for (const [index, node] of sequence.slice(1).entries()) {
    expect(
      sequence[index].compareDocumentPosition(node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  }
});

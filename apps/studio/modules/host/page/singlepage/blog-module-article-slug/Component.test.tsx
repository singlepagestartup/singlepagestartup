/**
 * BDD Suite: Exploring related Blog records through the Studio Host page.
 * Given an article with a linked category, author and private continuation,
 * when a visitor follows a card or changes the preview's access,
 * then the same overview shows public content and only authorized blocks.
 */
import type { ComponentProps } from "react";
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { Component as Page } from "../..";
import { frameworkCategoryPreviews } from "../../../../blog/category";
import { frameworkArticlePreviews } from "../../../../blog/article";

function render(props: ComponentProps<typeof Page>) {
  const page = JSDOM.fragment(renderToStaticMarkup(<Page {...props} />));
  expect(page.querySelectorAll("main")).toHaveLength(1);
  return page.querySelector("main")!;
}

test("a category shows only its articles and links them to the shared overview", () => {
  const index = render({ variant: "blog-module-article-find" });
  for (const category of frameworkCategoryPreviews) {
    expect(index.querySelector('a[href="' + category.href + '"]')).toBeTruthy();
    const page = render({
      variant: "blog-module-category-slug",
      categorySlug: category.slug,
    });
    expect(page.querySelector("h1")!.textContent).toBe(category.title);
    for (const article of frameworkArticlePreviews) {
      const link = page.querySelector('a[href="' + article.href + '"]');
      if (article.categorySlug !== category.slug) {
        expect(link).toBeNull();
        continue;
      }
      expect(link?.textContent).toContain(article.title);
      const overview = render({
        variant: "blog-module-article-slug",
        articleSlug: article.slug,
      });
      expect(overview.querySelector("h1")?.textContent).toBe(article.title);
      expect(
        overview
          .querySelector(
            '[data-model="article"][data-variant="overview-default"]',
          )
          ?.getAttribute("data-id"),
      ).toBe(article.id);
      expect(
        overview.querySelector('a[href="' + category.href + '"]')?.textContent,
      ).toContain(category.title);
    }
  }
});

test("the public description, author and replies stay visible whether or not a reader can open the private widget", () => {
  for (const access of ["locked", "granted"] as const) {
    const page = render({ variant: "blog-module-article-slug", access });
    const publicBlock = page.querySelector(
      '[data-relation="articles-to-website-builder-module-widgets"][data-variant="default"]',
    )!;
    const child = publicBlock.querySelector(
      '[data-module="website-builder"][data-model="widget"]',
    )!;
    expect(child.getAttribute("data-id")).toBeTruthy();
    expect(publicBlock.getAttribute("data-id")).toBeTruthy();
    expect(publicBlock.getAttribute("data-id")).not.toBe(
      child.getAttribute("data-id"),
    );
    expect(
      page.querySelector(
        '[data-relation="profiles-to-blog-module-articles"] [data-model="profile"]',
      )?.textContent,
    ).toContain(frameworkArticlePreviews[0].authorName);
    expect(
      page.querySelector(
        '[data-variant="profile-article-find-by-id-comment-find-default"]',
      )?.textContent,
    ).toContain("Use the existing reader");
    const privateBlock = page.querySelector(
      '[data-relation="articles-to-website-builder-module-widgets"][data-variant="private"]',
    )!;
    expect(Boolean(privateBlock.querySelector('[data-model="widget"]'))).toBe(
      access === "granted",
    );
    expect(Boolean(privateBlock.querySelector('[data-access="locked"]'))).toBe(
      access === "locked",
    );
    expect(
      page.querySelector('nav[aria-label="In this guide"]')?.textContent,
    ).not.toContain("Reader checklist");
  }
});

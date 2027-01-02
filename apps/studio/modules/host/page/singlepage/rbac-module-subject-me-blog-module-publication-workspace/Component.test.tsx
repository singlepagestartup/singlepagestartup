import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("the publication list has a page-level creation action, published and draft records", () => {
  const html = renderToStaticMarkup(<Page variant={variant} />);
  expect(html).toContain('data-ds-route="/rbac/subjects/publications"');
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toMatch(
    /<h1[^>]*>Статьи<\/h1>.*Новая статья<\/button><\/header>/,
  );
  expect(html).not.toContain('role="combobox"');
  expect(html).not.toContain("Профиль автора");
  for (const column of ["Статья", "Изменена", "Статус", "Доступ"]) {
    expect(html).toContain(">" + column + "</span>");
  }
  expect(html).toContain("Практическое руководство по подготовке макетов");
  expect(html).toContain("Черновик");
  expect(html).toContain("Опубликована");
  expect(html).not.toContain("Удалить статью");
  expect(
    html.match(/<li data-module="blog" data-model="article"/g),
  ).toHaveLength(4);
  expect(html).not.toContain("Продукты для публикаций");
  const empty = renderToStaticMarkup(
    <Page variant={variant} empty language="en" />,
  );
  expect(empty).not.toContain("Author profile");
  expect(empty).not.toContain('role="combobox"');
  expect(empty).toContain("New article");
  expect(empty).toContain("No articles yet");
});

test("creation and editing are directly addressable without a second profile picker", () => {
  for (const screen of ["new", "edit"] as const) {
    const html = renderToStaticMarkup(
      <Page variant={variant} screen={screen} />,
    );
    const path =
      "/rbac/subjects/publications/[social.profiles.id]/" +
      (screen === "new" ? "new" : "edit/[blog.articles.id]");
    expect(html).toContain('data-ds-route="' + path + '"');
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).not.toContain("Статьи</button>");
    expect(html).not.toContain("Статьи</a>");
    expect(html).toContain("Настройки статьи");
    expect(html.includes('aria-label="Удалить статью · ')).toBe(
      screen === "edit",
    );
    expect(html).toContain("Предпросмотр");
    expect(html).toContain("Заголовок для поиска");
    expect(html).toContain("Метаописание");
    expect(html).toContain("Статус статьи");
    expect(html).toContain("Доступ к статье");
    expect(html).toContain('data-slot="content-with-sidebar"');
    expect(html).toContain("Платные блоки");
    expect(html).toContain(
      screen === "new" ? "Опубликовать статью" : "Сохранить изменения",
    );
    expect(html).not.toContain("Профиль автора");
  }
  const denied = renderToStaticMarkup(
    <Page variant={variant} screen="edit" access="denied" />,
  );
  expect(denied).toContain("Статья недоступна.");
  expect(denied).not.toContain("Заметки к следующему выпуску");
});

test("guests can sign in without seeing an author's drafts or account actions", () => {
  const html = renderToStaticMarkup(
    <Page variant={variant} language="en" access="guest" />,
  );
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toContain("Articles");
  expect(html).toContain("Sign in to manage articles");
  expect(html).toContain("authentication-select-method--default");
  expect(html).not.toContain("New article");
  expect(html).not.toContain("Editorial calendar");
});

test("paid publishing shows the chosen product, store filter and lock at its placement", () => {
  const html = renderToStaticMarkup(
    <Page variant={variant} language="en" screen="edit" />,
  );
  expect(html).toContain('data-model="article" data-id="design"');
  expect(html).toContain('aria-label="Restrict block 1"');
  expect(html).toContain('aria-label="Make block public 2"');
  expect(html).toContain(
    'data-relation="articles-to-website-builder-module-widgets" data-id="design-review-placement"',
  );
  expect(html).toContain("Access products");
  expect(html).toContain("Filter by store");
  expect(html).toContain("Choose products");
  expect(html).toContain('data-model="product" data-id="design-practice"');
  expect(html).not.toContain("Практика дизайна");
});

test("publication notices and loading never expose the list or editor actions", () => {
  for (const [props, message, action] of [
    [
      { access: "no-profile" },
      "Set up your author profile",
      "rbac-module-subject-me-settings--default",
    ],
    [{ state: "error" }, "Couldn’t load articles", "Try again"],
    [{ state: "loading" }, "Loading…", "Updated"],
  ] as const) {
    const html = renderToStaticMarkup(
      <Page variant={variant} language="en" {...props} />,
    );
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain(message);
    expect(html).toContain(action);
    expect(html).not.toContain("New article");
    expect(html).not.toContain("Editorial calendar");
    expect(html).not.toContain("Delete article");
  }
});

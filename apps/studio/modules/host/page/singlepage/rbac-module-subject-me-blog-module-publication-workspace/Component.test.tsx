import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("the publication list has a page-level creation action, published and draft records", () => {
  const html = renderToStaticMarkup(<Page variant={variant} />);
  expect(html).toContain('data-ds-route="/rbac/subjects/publications"');
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toMatch(
    /<h1[^>]*>Мои публикации<\/h1>.*Новая статья<\/button><\/header>/,
  );
  expect(html).not.toContain('role="combobox"');
  expect(html).not.toContain("Профиль автора");
  for (const column of ["Статья", "Изменена", "Статус", "Доступ"]) {
    expect(html).toContain(">" + column + "</span>");
  }
  expect(html).toContain("Черновик");
  expect(html).toContain("Опубликована");
  expect(html).toContain(
    'aria-label="Удалить статью · Редакционный календарь"',
  );
  expect(html).not.toContain("Продукты для публикаций");
  const empty = renderToStaticMarkup(
    <Page variant={variant} empty language="en" />,
  );
  expect(empty).not.toContain("Author profile");
  expect(empty).not.toContain('role="combobox"');
  expect(empty).toContain("New article");
  expect(empty).toContain("No publications yet");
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
    expect(html).toContain("Мои публикации");
    expect(html).toContain("Настройки статьи");
    expect(html).toContain("Предпросмотр");
    expect(html).toContain("Заголовок для поиска");
    expect(html).toContain("Метаописание");
    expect(html).toContain("Статус статьи");
    expect(html).toContain("Доступ к статье");
    expect(html).toContain('data-slot="content-with-sidebar"');
    expect(html).toContain("Платные блоки");
    expect(html).toContain(
      screen === "new" ? "Опубликовать статью" : "Сохранить черновик",
    );
    expect(html).not.toContain("Профиль автора");
  }
  const denied = renderToStaticMarkup(
    <Page variant={variant} screen="edit" access="denied" />,
  );
  expect(denied).toContain("Статья недоступна.");
  expect(denied).not.toContain("Заметки к следующему выпуску");
  const oldProducts = renderToStaticMarkup(
    <Page variant={variant} screen="products" />,
  );
  expect(oldProducts).toContain('data-redirect-to="/crm/workspace"');
  expect(oldProducts).toContain("Создать компанию");
});

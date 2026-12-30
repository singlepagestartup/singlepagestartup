import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("the chat index starts without an open conversation and leaves creation available with no chats", () => {
  const html = renderToStaticMarkup(<Page variant={variant} />);
  expect(html).toContain('data-ds-route="/social/chats"');
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toContain("Поиск чатов");
  expect(html).toContain("Выберите чат");
  expect(html).toContain("Разработка");
  expect(html).not.toContain(
    'data-ds-block="social.widget.chat-overview-default"',
  );
  const empty = renderToStaticMarkup(<Page variant={variant} empty />);
  expect(empty).toContain("Чатов пока нет");
  expect(empty).toContain("Новый чат");
  expect(empty).not.toContain("Разработка");
});

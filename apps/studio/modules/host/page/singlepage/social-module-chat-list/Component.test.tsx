import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("the chat index starts without an open conversation and leaves creation available with no chats", () => {
  const html = renderToStaticMarkup(<Page variant={variant} />);
  expect(html).toContain('data-ds-route="/social/chats"');
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toContain("Поиск чатов");
  expect(html).toContain("Выберите чат");
  expect(JSDOM.fragment(html).querySelector("main")?.textContent).toContain(
    "Чат без названия",
  );
  expect(html).not.toContain(
    'data-ds-block="social.widget.chat-overview-default"',
  );
  const empty = renderToStaticMarkup(<Page variant={variant} empty />);
  expect(empty).toContain("Чатов пока нет");
  expect(empty).toContain("Новый чат");
  expect(
    JSDOM.fragment(empty).querySelector("main")?.textContent,
  ).not.toContain("Разработка");
});

test("chat, thread and denied states open directly without exposing messages to a denied participant", () => {
  const chat = renderToStaticMarkup(<Page variant={variant} conversation />);
  const chatList = JSDOM.fragment(chat).querySelector(
    'aside [data-variant="chat-list-default"]',
  );
  expect(
    chatList?.querySelector('button[aria-label="Поиск чатов"]'),
  ).toBeTruthy();
  expect(
    chatList?.querySelector('button[aria-label="Новый чат"]'),
  ).toBeTruthy();
  expect(chat).toContain('data-ds-route="/social/chats/[social.chats.id]"');
  expect(chat).toContain('data-ds-block="social.widget.chat-overview-default"');
  const thread = renderToStaticMarkup(
    <Page variant="social-module-chat-id-thread-id" language="ru" />,
  );
  expect(thread).toContain(
    'data-ds-route="/social/chats/[social.chats.id]/threads/[social.threads.id]"',
  );
  expect(thread).toContain("Сообщений пока нет");
  const fragment = JSDOM.fragment(thread);
  for (const [module, model] of [
    ["rbac", "subject"],
    ["social", "chat"],
    ["social", "thread"],
  ]) {
    expect(
      fragment.querySelector(
        '[data-module="' +
          module +
          '"][data-model="' +
          model +
          '"][data-variant][data-id]',
      ),
    ).toBeTruthy();
  }
  expect(fragment.querySelector("textarea")?.placeholder).toContain(
    "Shift+Enter",
  );
  const populated = JSDOM.fragment(
    renderToStaticMarkup(<Page variant={variant} conversation populated />),
  );
  expect(
    populated.querySelectorAll(
      '[data-module="social"][data-model="message"][data-id][data-variant="bubble-default"]',
    ),
  ).toHaveLength(3);
  expect(populated.textContent).toContain("Планы на квартал");
  const denied = renderToStaticMarkup(
    <Page variant={variant} conversation denied />,
  );
  expect(denied).toContain("Доступ к этой беседе закрыт.");
  expect(denied).not.toContain(
    'data-ds-block="social.widget.chat-overview-default"',
  );
});

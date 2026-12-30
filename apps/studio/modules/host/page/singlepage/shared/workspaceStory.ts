import { workspaceLinks } from "../framework/navigation";

export function workspaceParameters(
  story: (typeof workspaceLinks)[number]["story"],
) {
  const page = workspaceLinks.find((item) => item.story === story)!;
  return {
    layout: "fullscreen",
    docs: {
      description: {
        component: `${page.ru}. [Открыть на сайте](https://singlepagestartup.com/ru${page.path}) · [Открыть локально](http://localhost:3000/ru${page.path}). Для проверки на сайте войдите в аккаунт. В Studio используются данные примера.`,
      },
      story: { inline: false, height: "860px" },
    },
  };
}

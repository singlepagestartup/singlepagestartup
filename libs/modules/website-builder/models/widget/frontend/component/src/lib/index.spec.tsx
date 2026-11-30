import { renderToStaticMarkup } from "react-dom/server";
import { Component } from "./index";

jest.mock("./singlepage/variants", () => ({
  variants: {
    "navbar-default": () => <nav>Base navigation</nav>,
    "content-help-default": () => <main>Help</main>,
  },
}));

jest.mock("./startup/variants", () => ({
  variants: {
    "navbar-default": () => <nav>Project navigation</nav>,
    "content-ai-chat-help": () => <main>Project help</main>,
  },
}));

it("renders a saved navbar with the project's current navigation", () => {
  const markup = renderToStaticMarkup(
    <Component {...({ isServer: true, variant: "navbar-ai-chat" } as any)} />,
  );
  expect(markup).toContain("Project navigation");
});

it("keeps a variant that the child project still registers by its saved name", () => {
  const markup = renderToStaticMarkup(
    <Component
      {...({ isServer: true, variant: "content-ai-chat-help" } as any)}
    />,
  );
  expect(markup).toContain("Project help");
});

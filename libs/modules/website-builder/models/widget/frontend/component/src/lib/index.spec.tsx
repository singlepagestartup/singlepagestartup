import { renderToStaticMarkup } from "react-dom/server";
import { Component } from "./index";

jest.mock("./singlepage/variants", () => ({
  variants: {
    "navbar-default": () => <nav>Base navigation</nav>,
    "content-help-default": () => <section>Help</section>,
  },
}));

jest.mock("./startup/variants", () => ({
  variants: {
    "navbar-default": () => <nav>Project navigation</nav>,
    "content-project-help": () => <section>Project help</section>,
  },
}));

it.each(["navbar-legacy", "constructor"])(
  "leaves unregistered variant %s empty",
  (variant) => {
    const markup = renderToStaticMarkup(
      <Component {...({ isServer: true, variant } as any)} />,
    );
    expect(markup).toBe("");
  },
);

it("uses the Startup override for the registered navbar", () => {
  const markup = renderToStaticMarkup(
    <Component {...({ isServer: true, variant: "navbar-default" } as any)} />,
  );
  expect(markup).toContain("Project navigation");
});

it("keeps a variant that the child project still registers by its saved name", () => {
  const markup = renderToStaticMarkup(
    <Component
      {...({ isServer: true, variant: "content-project-help" } as any)}
    />,
  );
  expect(markup).toContain("Project help");
});

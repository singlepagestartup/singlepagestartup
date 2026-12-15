/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { Component } from "./Component";
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...values: any[]) => values.filter(Boolean).join(" "),
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  TipTap: ({ value }: any) => <div>{value}</div>,
}));
jest.mock(
  "@sps/website-builder/relations/slides-to-file-storage-module-files/frontend/component",
  () => ({
    Component: ({ variant, children, data, dataSource }: any) =>
      variant === "find" ? (
        children({ data: [{ id: "media", orderIndex: 1, variant: "default" }] })
      ) : (
        <i data-link={data.id} data-source={dataSource} />
      ),
  }),
);
jest.mock(
  "@sps/website-builder/relations/slides-to-buttons-arrays/frontend/component",
  () => ({
    Component: ({ variant, children, data, dataSource }: any) =>
      variant === "find" ? (
        children({ data: [{ id: "cta", orderIndex: 1, variant: "default" }] })
      ) : (
        <a href="/saved-cta" data-link={data.id} data-source={dataSource}>
          Saved CTA
        </a>
      ),
  }),
);
const data = {
  id: "slide",
  title: {},
  url: "https://example.com/saved",
  subtitle: {},
  description: {},
};
it.each([true, false])(
  "reuses both loaded slide relations (isServer=%s)",
  (isServer) => {
    const { container } = render(
      <Component
        isServer={isServer}
        variant="default"
        data={data as any}
        language="en"
      />,
    );
    for (const id of ["cta", "media"]) {
      expect(
        container
          .querySelector(`[data-link="${id}"]`)
          ?.getAttribute("data-source"),
      ).toBe("props");
    }
  },
);
it("keeps a saved destination available without a localized title", () => {
  render(
    <Component
      isServer={false}
      variant="default"
      data={data as any}
      language="en"
    />,
  );
  expect(
    screen.getByRole("link", { name: "Open slide" }).getAttribute("href"),
  ).toBe(data.url);
  expect(
    screen.getByRole("link", { name: "Saved CTA" }).closest("a a"),
  ).toBeNull();
});
it("keeps title and CTA destinations independent", () => {
  render(
    <Component
      isServer={false}
      variant="default"
      data={{ ...data, title: { en: "Saved title" } } as any}
      language="en"
    />,
  );
  expect(
    screen.getByRole("link", { name: "Saved title" }).getAttribute("href"),
  ).toBe(data.url);
  expect(
    screen.getByRole("link", { name: "Saved CTA" }).getAttribute("href"),
  ).toBe("/saved-cta");
});

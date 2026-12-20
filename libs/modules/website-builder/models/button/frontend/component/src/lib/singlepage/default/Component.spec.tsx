/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { Component } from "./Component";

it("identifies a button on its actual link when the requested view differs from the saved variant", () => {
  render(
    <Component
      variant="default"
      isServer={false}
      language="en"
      data={
        {
          id: "button-id",
          variant: "primary",
          url: "/",
          title: { en: "Home" },
        } as any
      }
    />,
  );
  const link = screen.getByRole("link", { name: "Home" });
  expect(link.dataset).toMatchObject({
    module: "website-builder",
    model: "button",
    variant: "default",
    id: "button-id",
  });
  expect(link.dataset.relation).toBeUndefined();
});

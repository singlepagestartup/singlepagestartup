/** @jest-environment jsdom */
import { render } from "@testing-library/react";
import { Component } from "./Component";

jest.mock("@sps/shared-frontend-client-utils", () => ({ cn: () => "" }));
jest.mock("@sps/shared-configuration", () => ({
  internationalization: { languages: ["en"] },
}));
jest.mock("@sps/shared-utils", () => ({
  saveLanguageContext: (path: string) => path,
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock(
  "@sps/rbac/relations/subjects-to-identities/frontend/component",
  () => ({
    Component: ({ children }: any) =>
      children({
        data: [
          { id: "first-link", identityId: "first" },
          { id: "second-link", identityId: "second" },
        ],
      }),
  }),
);
jest.mock("@sps/rbac/models/identity/frontend/component", () => ({
  Component: ({ apiProps, children }: any) => {
    const id = apiProps.params.filters.and[0].value;
    return children({ data: [{ id, email: `${id}@example.org` }] });
  },
}));

it("keeps each email on its Identity with that Identity's own Subject link", () => {
  const { getByText } = render(
    <Component
      data={{
        id: "subject",
        slug: "member",
        variant: "default",
        createdAt: new Date(),
        updatedAt: new Date(),
        tokensValidAfter: null,
      }}
      language="en"
      isServer={false}
      variant="default"
      dataSource="props"
    />,
  );
  for (const id of ["first", "second"]) {
    const identity = getByText(`${id}@example.org`).closest(
      '[data-model="identity"]',
    );
    expect(identity?.getAttribute("data-id")).toBe(id);
    const link = identity?.closest('[data-relation="subjects-to-identities"]');
    expect(link?.getAttribute("data-id")).toBe(`${id}-link`);
    expect(
      link?.closest('[data-model="subject"]')?.getAttribute("data-id"),
    ).toBe("subject");
  }
});

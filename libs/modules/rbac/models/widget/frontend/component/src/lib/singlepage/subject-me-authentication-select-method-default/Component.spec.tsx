/**
 * BDD Suite: Functional and presentation Widgets.
 * Given: RBAC authentication Widgets with explicit default links.
 * When: their public variants render independent Website Builder presentations.
 * Then: the selected form and saved content survive without relation-specific modes.
 * @jest-environment jsdom
 */
import { cleanup, render, screen } from "@testing-library/react";
let action = "select-method";
let contentOverrides: Record<string, unknown> = {};
const relationRead = jest.fn();
const contentRead = jest.fn();
const link = () => ({
  id: `link-${action}`,
  widgetId: `rbac-${action}`,
  websiteBuilderModuleWidgetId: `website-${action}`,
  variant: "default",
});
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/rbac/models/widget/sdk/client", () => ({
  Provider: ({ children }: any) => <>{children}</>,
  api: {
    findById: ({ id }: any) => ({
      data: { id, variant: `subject-me-authentication-${action}-default` },
      isLoading: false,
    }),
  },
}));
jest.mock("@sps/rbac/models/widget/sdk/server", () => ({ api: {} }));
jest.mock(
  "@sps/rbac/relations/widgets-to-website-builder-module-widgets/sdk/client",
  () => ({
    Provider: ({ children }: any) => <>{children}</>,
    api: {
      find: (props: any) => {
        relationRead(props);
        const owner = props.params.filters.and.find(
          (filter: any) => filter.column === "widgetId",
        ).value;
        return {
          data: [
            {
              ...link(),
              widgetId: owner,
              websiteBuilderModuleWidgetId: `website-${owner}`,
            },
          ],
          isLoading: false,
        };
      },
      findById: () => ({ data: link(), isLoading: false }),
    },
  }),
);
jest.mock(
  "@sps/rbac/relations/widgets-to-website-builder-module-widgets/sdk/server",
  () => ({ api: {} }),
);
jest.mock("@sps/website-builder/models/widget/sdk/client", () => ({
  Provider: ({ children }: any) => <>{children}</>,
  api: {
    find: (props: any) => {
      contentRead(props);
      const id = props.params.filters.and.find(
        (filter: any) => filter.column === "id",
      ).value;
      return {
        data: [
          {
            id,
            variant: "content-authentication-default",
            title: { en: `Title ${id}` },
            ...contentOverrides,
          },
        ],
        isLoading: false,
      };
    },
  },
}));
jest.mock("@sps/website-builder/models/widget/sdk/server", () => ({ api: {} }));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: (props: any) => (
    <form aria-label={`${props.variant}-${props.mode}`} />
  ),
}));
jest.mock(
  "@sps/website-builder/relations/widgets-to-file-storage-module-files/frontend/component",
  () => ({
    Component: (props: any) =>
      props.variant === "find" ? (
        props.children({
          data: [
            {
              id: "saved-photo-link",
              widgetId: props.apiProps.params.filters.and[0].value,
            },
          ],
        })
      ) : (
        <img
          src={`/images/${props.data.widgetId}.png`}
          alt={
            props.language === "ru" ? "Фотография страницы" : "Page photograph"
          }
        />
      ),
  }),
);
import { Component as Widget } from "@sps/rbac/models/widget/frontend/component";
afterEach(() => {
  cleanup();
  contentOverrides = {};
});
it.each(["select-method", "registration", "forgot-password", "reset-password"])(
  "renders %s auth through that RBAC instance's link and preserves its frame",
  (value) => {
    action = value;
    relationRead.mockClear();
    contentRead.mockClear();
    const { container } = render(
      <Widget
        isServer={false}
        variant={`subject-me-authentication-${action}-default` as any}
        data={{ id: `rbac-${action}` } as any}
        language="en"
      />,
    );
    expect(relationRead).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [{ column: "widgetId", method: "eq", value: `rbac-${action}` }],
        },
      },
    });
    expect(contentRead).toHaveBeenCalledTimes(1);
    expect(contentRead).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [
            { column: "id", method: "eq", value: `website-rbac-${action}` },
          ],
        },
      },
    });
    expect(
      container.querySelector(
        `[data-variant="content-authentication-default" ]`,
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole("img")).toHaveLength(1);
    const subjectVariant =
      action === "select-method" ? "authentication" : action;
    expect(
      screen.getByRole("form", {
        name: `authentication-email-and-password-form-default-${subjectVariant}`,
      }),
    ).toBeTruthy();
  },
);

it("keeps two same-variant authentication instances bound to their own saved content", () => {
  action = "select-method";
  const { container } = render(
    <>
      <Widget
        language="en"
        isServer={false}
        variant="subject-me-authentication-select-method-default"
        data={{ id: "rbac-a" } as any}
      />
      <Widget
        language="en"
        isServer={false}
        variant="subject-me-authentication-select-method-default"
        data={{ id: "rbac-b" } as any}
      />
    </>,
  );
  const frames = [
    ...container.querySelectorAll(
      '[data-module="website-builder"][data-variant="content-authentication-default"]',
    ),
  ];
  expect(
    screen.getByRole("heading", { name: "Title website-rbac-a" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "Title website-rbac-b" }),
  ).toBeTruthy();
  expect(frames.map((frame) => frame.getAttribute("data-id")).sort()).toEqual([
    "website-rbac-a",
    "website-rbac-b",
  ]);
});

it("leaves a Widget with the retired registration variant empty", () => {
  const { container } = render(
    <Widget
      isServer={false}
      variant={"subject-me-authentication-registration-ai-chat" as any}
      data={{ id: "rbac-registration" } as any}
      language="en"
    />,
  );
  expect(container.innerHTML).toBe("");
});

/** BDD Scenario: edited presentation content is independent from the registration operation. */
it("renders saved localized registration copy through the default relation without losing its form", () => {
  action = "registration";
  contentOverrides = {
    title: { ru: "Мой заголовок" },
    subtitle: { ru: "Моё вступление" },
    description: { ru: "Моя информация" },
  };
  const { container } = render(
    <Widget
      isServer={false}
      variant="subject-me-authentication-registration-default"
      data={{ id: "rbac-registration" } as any}
      language="ru"
    />,
  );
  expect(screen.getByRole("heading", { name: "Мой заголовок" })).toBeTruthy();
  expect(screen.getByText("Моё вступление")).toBeTruthy();
  expect(screen.getByText("Моя информация")).toBeTruthy();
  expect(
    screen.getByRole("form", {
      name: "authentication-email-and-password-form-default-registration",
    }),
  ).toBeTruthy();
  expect(
    container.querySelector(
      '[data-relation="widgets-to-website-builder-module-widgets"][data-variant="default"]',
    ),
  ).toBeTruthy();
  expect(screen.getAllByRole("img")).toHaveLength(1);
});

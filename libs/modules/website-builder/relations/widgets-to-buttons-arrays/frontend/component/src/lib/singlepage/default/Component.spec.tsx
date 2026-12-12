import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as WidgetsToButtonsArrays } from "@sps/website-builder/relations/widgets-to-buttons-arrays/frontend/component";
import type { IModel } from "./interface";

const mockFindById = jest.fn();
const mockFindButtonsArray = jest.fn();

jest.mock("../../startup/variants", () => ({
  variants: { default: () => <p>Project buttons</p> },
}));
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: PropsWithChildren) => children,
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...classes: Array<string | null | undefined>) =>
    classes.filter(Boolean).join(" "),
}));
jest.mock(
  "@sps/website-builder/models/buttons-array/frontend/component",
  () => ({
    Component: (props: { apiProps: unknown }) => {
      mockFindButtonsArray(props.apiProps);
      return null;
    },
  }),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/client",
  () => ({
    Provider: ({ children }: PropsWithChildren) => children,
    api: { findById: (...args: unknown[]) => mockFindById(...args) },
  }),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/server",
  () => ({ api: { findById: (...args: unknown[]) => mockFindById(...args) } }),
);
jest.mock("../admin-v2/form", () => ({}));
jest.mock("../admin-v2/select-input", () => ({}));
jest.mock("../admin-v2/table", () => ({}));
jest.mock("../admin-v2/table-row", () => ({}));
jest.mock("../admin/form", () => ({}));
jest.mock("../admin/select-input", () => ({}));
jest.mock("../admin/table", () => ({}));
jest.mock("../admin/table-row", () => ({}));
jest.mock("../find", () => ({}));
jest.mock("../hidden", () => ({}));

const relation = {
  id: "link-1",
  widgetId: "widget-1",
  buttonsArrayId: "buttons-1",
  className: null,
  orderIndex: 0,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

beforeEach(() => jest.clearAllMocks());

it("keeps the additional and extra links independent of the Startup default", () => {
  const markup = renderToStaticMarkup(
    <>
      {(["default", "additional", "extra"] as const).map((variant) => (
        <WidgetsToButtonsArrays
          key={variant}
          variant={variant}
          language="en"
          isServer
          dataSource="props"
          data={{ ...relation, variant } satisfies IModel}
        />
      ))}
    </>,
  );

  expect(markup).toContain("<p>Project buttons</p>");
  expect(markup).toContain('data-variant="additional"');
  expect(markup).toContain('data-variant="extra"');
  expect(mockFindById).not.toHaveBeenCalled();
  expect(mockFindButtonsArray).toHaveBeenCalledTimes(2);
  expect(mockFindButtonsArray).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "id", method: "eq", value: relation.buttonsArrayId }],
      },
    },
  });
});

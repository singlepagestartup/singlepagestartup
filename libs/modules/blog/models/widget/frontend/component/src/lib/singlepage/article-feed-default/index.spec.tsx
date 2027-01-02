/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import type { PropsWithChildren, ReactNode } from "react";
import { ClientCompositionProvider } from "@sps/blog/frontend/component/provider";
import { Component } from "./index";
import type { IClientReaderProps, IComponentProps, IModel } from "./interface";

const mockProvider = jest.fn(({ children }: PropsWithChildren) => children);
const mockClientWidget = jest.fn();
const mockServerWidget = jest.fn();
const mockList = jest.fn();
const mockCount = jest.fn();
const mockRefetchList = jest.fn();
const mockRefetchCount = jest.fn();
const mockBoundary = jest.fn((_props: IClientReaderProps) => undefined);
const mockFrameFind = jest.fn();
const mockFrame = { id: "frame-link" };

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: PropsWithChildren) => children,
}));
jest.mock("@sps/blog/models/widget/sdk/client", () => ({
  Provider: (props: PropsWithChildren) => mockProvider(props),
  api: { findById: (...args: unknown[]) => mockClientWidget(...args) },
}));
jest.mock("@sps/blog/models/widget/sdk/server", () => ({
  api: { findById: (...args: unknown[]) => mockServerWidget(...args) },
}));
jest.mock("@sps/blog/models/article/sdk/client", () => ({
  api: {
    find: (...args: unknown[]) => mockList(...args),
    count: (...args: unknown[]) => mockCount(...args),
  },
}));
jest.mock("@sps/blog/models/article/frontend/component", () => ({
  Component: ({
    data,
    author,
  }: {
    data: { id: string };
    author: ReactNode;
  }) => (
    <p>
      {data.id}
      {author}
    </p>
  ),
}));
jest.mock(
  "@sps/blog/relations/widgets-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (props: {
      variant: string;
      apiProps?: unknown;
      children:
        ((result: { data: (typeof mockFrame)[] }) => ReactNode) | ReactNode;
      footer?: ReactNode;
    }) => {
      if (typeof props.children === "function") {
        mockFrameFind(props.apiProps);
        return props.children({ data: [mockFrame] });
      }
      return (
        <section>
          {props.children}
          {props.footer}
        </section>
      );
    },
  }),
);
jest.mock("./client", () => ({
  Component: (props: IClientReaderProps) => {
    mockBoundary(props);
    const { Component: Reader } = jest.requireActual(
      "./client",
    ) as typeof import("./client");
    return <Reader {...props} />;
  },
}));

const widget = {
  id: "widget-id",
  className: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  variant: "article-feed-default",
  adminTitle: "Saved widget",
  slug: "saved-widget",
  title: null,
  subtitle: null,
  description: null,
} satisfies IModel;

const props: IComponentProps = {
  language: "en",
  isServer: false,
  variant: "article-feed-default",
  data: widget,
  className: "widget-class",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockClientWidget.mockReturnValue({ data: widget, isLoading: false });
  mockList.mockImplementation(({ params }: { params: { offset: number } }) => ({
    data: [{ id: `entry-${params.offset}` }],
    refetch: mockRefetchList,
  }));
  mockCount.mockReturnValue({ data: 14, refetch: mockRefetchCount });
});

it("excludes drafts from both page totals and the ordered results before applying the page offset", () => {
  render(<Component {...props} />);
  expect(screen.getByText("entry-0")).toBeTruthy();
  expect(mockClientWidget).toHaveBeenCalledWith({ id: widget.id });
  const filters = {
    and: [{ column: "variant", method: "ne", value: "hidden" }],
  };
  expect(mockCount).toHaveBeenCalledWith({ params: { filters } });
  expect(mockFrameFind).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "widgetId", method: "eq", value: widget.id }],
      },
      orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
    },
  });

  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("entry-6")).toBeTruthy();
  expect(mockList).toHaveBeenLastCalledWith({
    params: {
      filters,
      limit: 6,
      offset: 6,
      orderBy: {
        and: [
          { column: "createdAt", method: "desc" },
          { column: "id", method: "asc" },
        ],
      },
    },
  });
  expect(mockCount).toHaveBeenLastCalledWith({ params: { filters } });
  expect(mockClientWidget).toHaveBeenLastCalledWith({ id: widget.id });

  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  expect(screen.getByText("entry-0")).toBeTruthy();
});

it("retries the list and the total through their respective SDK readers", () => {
  mockList.mockReturnValue({ isError: true, refetch: mockRefetchList });
  render(<Component {...props} dataSource="props" />);

  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(mockRefetchList).toHaveBeenCalledTimes(1);
  expect(mockRefetchCount).toHaveBeenCalledTimes(1);
  expect(mockClientWidget).not.toHaveBeenCalled();
});

it("forwards the loaded Widget and explicit UI props to the client boundary", () => {
  const serverAuthor = jest.fn(() => <span>Server author</span>);
  const clientAuthor = jest.fn(() => <span>Client author</span>);
  render(
    <ClientCompositionProvider renderAuthor={clientAuthor}>
      <Component
        {...props}
        isServer
        dataSource="props"
        renderAuthor={serverAuthor}
      />
    </ClientCompositionProvider>,
  );
  expect(serverAuthor).not.toHaveBeenCalled();
  expect(screen.getByText("Client author")).toBeTruthy();
  expect(mockBoundary).toHaveBeenLastCalledWith({
    variant: props.variant,
    language: props.language,
    className: props.className,
    data: widget,
    renderAuthor: undefined,
  });
  expect(mockProvider).not.toHaveBeenCalled();
  expect(mockClientWidget).not.toHaveBeenCalled();
  expect(mockServerWidget).not.toHaveBeenCalled();
});

/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import type { PropsWithChildren, ReactNode } from "react";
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
jest.mock("@sps/social/models/widget/sdk/client", () => ({
  Provider: (props: PropsWithChildren) => mockProvider(props),
  api: { findById: (...args: unknown[]) => mockClientWidget(...args) },
}));
jest.mock("@sps/social/models/widget/sdk/server", () => ({
  api: { findById: (...args: unknown[]) => mockServerWidget(...args) },
}));
jest.mock("@sps/social/models/profile/sdk/client", () => ({
  api: {
    authorFind: (...args: unknown[]) => mockList(...args),
    authorFindCount: (...args: unknown[]) => mockCount(...args),
  },
}));
jest.mock("@sps/social/models/profile/frontend/component", () => ({
  Component: ({ data }: { data: { id: string } }) => <p>{data.id}</p>,
}));
jest.mock(
  "@sps/social/relations/widgets-to-website-builder-module-widgets/frontend/component",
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
  variant: "author-list-default",
  adminTitle: "Saved widget",
  slug: "saved-widget",
  title: null,
  subtitle: null,
  description: null,
} satisfies IModel;

const props: IComponentProps = {
  language: "en",
  isServer: false,
  variant: "author-list-default",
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
  mockCount.mockReturnValue({ data: 27, refetch: mockRefetchCount });
});

it("uses the current page offset while preserving the ordered frame and separate Widget and count reads", () => {
  render(<Component {...props} />);
  expect(screen.getByText("entry-0")).toBeTruthy();
  expect(mockClientWidget).toHaveBeenCalledWith({ id: widget.id });
  expect(mockCount).toHaveBeenCalledWith({});
  expect(mockFrameFind).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "widgetId", method: "eq", value: widget.id }],
      },
      orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
    },
  });

  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("entry-12")).toBeTruthy();
  expect(mockList).toHaveBeenLastCalledWith({
    params: {
      limit: 12,
      offset: 12,
    },
  });
  expect(mockCount).toHaveBeenLastCalledWith({});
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
  render(<Component {...props} isServer dataSource="props" />);
  expect(mockBoundary).toHaveBeenLastCalledWith({
    variant: props.variant,
    language: props.language,
    className: props.className,
    data: widget,
  });
  expect(mockProvider).not.toHaveBeenCalled();
  expect(mockClientWidget).not.toHaveBeenCalled();
  expect(mockServerWidget).not.toHaveBeenCalled();
});

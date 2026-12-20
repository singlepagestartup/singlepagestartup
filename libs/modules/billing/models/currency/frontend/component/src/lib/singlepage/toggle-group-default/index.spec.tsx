import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import type { PropsWithChildren, ReactNode } from "react";
import { Component } from "./index";
import type { IComponentProps, IModel } from "./interface";

const mockProvider = jest.fn(({ children }: PropsWithChildren) => children);
const mockClientFind = jest.fn();
const mockServerFind = jest.fn();
interface IField {
  options: [string, string, ReactNode][];
}
const mockField = jest.fn(({ options }: IField) => (
  <div>Currency field{options.map(([, , label]) => label)}</div>
));

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...classes: Array<string | undefined>) =>
    classes.filter(Boolean).join(" "),
}));
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: PropsWithChildren) => children,
  FormField: (props: IField) => mockField(props),
}));
jest.mock("@sps/billing/models/currency/sdk/client", () => ({
  Provider: (props: PropsWithChildren) => mockProvider(props),
  api: { find: (...args: unknown[]) => mockClientFind(...args) },
}));
jest.mock("@sps/billing/models/currency/sdk/server", () => ({
  api: { find: (...args: unknown[]) => mockServerFind(...args) },
}));

const currency = {
  id: "currency-id",
  title: "Euro",
  adminTitle: "Euro",
  slug: "euro",
  symbol: "€",
  isDefault: true,
  minorUnitDigits: 2,
  variant: "default",
  createdAt: new Date(0),
  updatedAt: new Date(0),
} satisfies IModel;

const props: IComponentProps = {
  language: "en",
  isServer: false,
  variant: "toggle-group-default",
  form: {} as IComponentProps["form"],
  formFieldName: "currency",
  label: "Currency",
  apiProps: {
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: "euro" }] },
    },
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockClientFind.mockReturnValue({
    data: [currency],
    isLoading: false,
    isFetching: false,
  });
  mockServerFind.mockResolvedValue([currency]);
});

it.each([false, true])(
  "loads currencies in the chosen runtime (isServer=%s)",
  async (isServer) => {
    const stream = await renderToReadableStream(
      <Component {...props} isServer={isServer} />,
    );
    expect(await new Response(stream).text()).toContain("Currency field");
    expect(isServer ? mockServerFind : mockClientFind).toHaveBeenCalledTimes(1);
    expect(isServer ? mockServerFind : mockClientFind).toHaveBeenCalledWith(
      props.apiProps,
    );
    expect(isServer ? mockClientFind : mockServerFind).not.toHaveBeenCalled();
    expect(mockField).toHaveBeenCalledWith(
      expect.objectContaining({
        form: props.form,
        name: "currency",
        label: "Currency",
        options: [[currency.id, currency.symbol, expect.anything()]],
      }),
    );
  },
);

it("identifies each supplied currency without a Provider or SDK request", () => {
  const second = { ...currency, id: "another-currency", symbol: "$" };
  const html = renderToStaticMarkup(
    <Component {...props} dataSource="props" data={[currency, second]} />,
  );
  expect(html).toContain('data-id="currency-id"');
  expect(html).toContain('data-id="another-currency"');
  expect(mockClientFind).not.toHaveBeenCalled();
  expect(mockServerFind).not.toHaveBeenCalled();
  expect(mockProvider).not.toHaveBeenCalled();
});

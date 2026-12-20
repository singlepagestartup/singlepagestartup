import type { PropsWithChildren } from "react";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { Component as WidgetsToFileStorageModuleFiles } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/frontend/component";
import { variants } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type { IModel } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type { IComponentProps as IDefaultProps } from "../default/interface";
import type { IComponentProps as IPriorityImageProps } from "./interface";

const mockStartupDefault = jest.fn();
const mockStartupPriority = jest.fn();
const mockFileLookup = jest.fn();
const mockFileRender = jest.fn();
const mockProvider = jest.fn(({ children }: PropsWithChildren) => children);
const mockClientFindById = jest.fn();
const mockServerFindById = jest.fn();

jest.mock("../../startup/variants", () => ({
  variants: {
    default: (props: IDefaultProps) => {
      mockStartupDefault(props);
      const { Component: Default } = jest.requireActual("../default");
      return <Default {...props} />;
    },
    "priority-image": (props: IPriorityImageProps) => {
      mockStartupPriority(props);
      const { Component: PriorityImage } = jest.requireActual(".");
      return <PriorityImage {...props} />;
    },
  },
}));
jest.mock("@sps/file-storage/models/file/frontend/component", () => ({
  Component: (props: {
    variant: string;
    apiProps?: unknown;
    children: (result: {
      data: { id: string; variant: string }[];
    }) => React.ReactNode;
  }) => {
    if (props.variant === "find") {
      mockFileLookup(props.apiProps);
      return props.children({ data: [{ id: "file-id", variant: "default" }] });
    }
    mockFileRender(props);
    return null;
  },
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  cn: (...values: Array<string | undefined>) =>
    values.filter(Boolean).join(" "),
}));
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: PropsWithChildren) => children,
}));
jest.mock(
  "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/client",
  () => ({
    Provider: (props: PropsWithChildren) => mockProvider(props),
    api: { findById: (...args: unknown[]) => mockClientFindById(...args) },
  }),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/server",
  () => ({
    api: { findById: (...args: unknown[]) => mockServerFindById(...args) },
  }),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-file-storage-module-files/backend/repository/database",
  () => ({}),
);
jest.mock("@sps/shared-utils", () => ({}));
jest.mock("@sps/shared-frontend-components/singlepage/hidden", () => ({
  Component: () => null,
}));
jest.mock("../admin-v2/form", () => ({}));
jest.mock("../admin-v2/select-input", () => ({}));
jest.mock("../admin-v2/table", () => ({}));
jest.mock("../admin-v2/table-row", () => ({}));
jest.mock("../admin/form", () => ({}));
jest.mock("../admin/select-input", () => ({}));
jest.mock("../admin/table", () => ({}));
jest.mock("../admin/table-row", () => ({}));
jest.mock("../find", () => ({}));

const relation = {
  id: "relation-id",
  variant: "priority-image",
  widgetId: "hero-id",
  fileStorageModuleFileId: "file-id",
  className: null,
  orderIndex: 0,
  createdAt: new Date(0),
  updatedAt: new Date(0),
} satisfies IModel;

beforeEach(() => jest.clearAllMocks());

it("keeps priority local to one link and dispatches each Startup key independently", () => {
  expect(variants).toContain("priority-image");
  renderToStaticMarkup(
    <>
      <WidgetsToFileStorageModuleFiles
        variant="priority-image"
        dataSource="props"
        data={relation}
        isServer
        language="ru"
      />
      <WidgetsToFileStorageModuleFiles
        variant="default"
        dataSource="props"
        data={{ ...relation, id: "second-relation", variant: "default" }}
        isServer
        language="ru"
      />
    </>,
  );

  expect(mockStartupPriority).toHaveBeenCalledTimes(1);
  expect(mockStartupDefault).toHaveBeenCalledTimes(1);
  expect(mockStartupDefault).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ id: "second-relation" }),
    }),
  );
  expect(mockProvider).not.toHaveBeenCalled();
  expect(mockClientFindById).not.toHaveBeenCalled();
  expect(mockServerFindById).not.toHaveBeenCalled();
  expect(mockFileLookup).toHaveBeenCalledTimes(2);
  expect(mockFileLookup).toHaveBeenCalledWith({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: "file-id" }] },
    },
  });
  expect(mockFileRender).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({
      variant: "default",
      dataSource: "props",
      language: "ru",
      prioritizeImage: true,
    }),
  );
  expect(mockFileRender.mock.calls[1][0]).not.toHaveProperty("prioritizeImage");
});

describe.each(["default", "priority-image"] as const)("%s", (variant) => {
  const data = { ...relation, variant };
  const savedLink = { ...data, className: "loaded-link" };

  it("loads by ID through the server SDK", async () => {
    mockServerFindById.mockResolvedValue(savedLink);
    const stream = await renderToReadableStream(
      <WidgetsToFileStorageModuleFiles
        variant={variant}
        data={data}
        isServer
        language="ru"
      />,
    );
    const html = await new Response(stream).text();

    expect(html).toContain("loaded-link");
    expect(html).toContain(`data-variant="${variant}"`);
    expect(html).toContain('data-id="relation-id"');
    expect(mockServerFindById).toHaveBeenCalledTimes(1);
    expect(mockServerFindById).toHaveBeenCalledWith({ id: data.id });
    expect(mockClientFindById).not.toHaveBeenCalled();
    expect(mockProvider).toHaveBeenCalledTimes(1);
    expect(mockFileLookup).toHaveBeenCalledTimes(1);
  });

  it("loads by ID through the client SDK", () => {
    mockClientFindById.mockReturnValue({ data: savedLink, isLoading: false });
    const html = renderToStaticMarkup(
      <WidgetsToFileStorageModuleFiles
        variant={variant}
        data={data}
        isServer={false}
        language="ru"
      />,
    );

    expect(html).toContain("loaded-link");
    expect(mockClientFindById).toHaveBeenCalledTimes(1);
    expect(mockClientFindById).toHaveBeenCalledWith({ id: data.id });
    expect(mockServerFindById).not.toHaveBeenCalled();
    expect(mockProvider).toHaveBeenCalledTimes(1);
    expect(mockFileLookup).toHaveBeenCalledTimes(1);
  });
});

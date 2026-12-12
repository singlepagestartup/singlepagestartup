import { renderToStaticMarkup } from "react-dom/server";
import { Component as WidgetsToFileStorageModuleFiles } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/frontend/component";
import { variants } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type { IModel } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type { IComponentProps as IDefaultProps } from "../default/interface";

const mockStartupDefault = jest.fn();
const mockFileLookup = jest.fn();
const mockFileRender = jest.fn();

jest.mock("../../startup/variants", () => ({
  variants: {
    default: (props: IDefaultProps) => {
      mockStartupDefault(props);
      const { Component: Default } = jest.requireActual("../default");
      return <Default {...props} />;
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
jest.mock("@sps/shared-frontend-components/singlepage/default", () => ({
  Component: ({ Component: View, dataSource, ...props }: any) => {
    expect(dataSource).toBe("props");
    return <View {...props} dataSource={dataSource} />;
  },
}));
jest.mock(
  "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/client",
  () => ({}),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/server",
  () => ({}),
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

it("registers the saved priority variant and uses the effective default relation", () => {
  expect(variants).toContain("priority-image");
  renderToStaticMarkup(
    <WidgetsToFileStorageModuleFiles
      variant="priority-image"
      dataSource="props"
      data={relation}
      isServer
      language="ru"
    />,
  );

  expect(mockStartupDefault).toHaveBeenCalledWith(
    expect.objectContaining({ variant: "default", prioritizeImage: true }),
  );
  expect(mockFileLookup).toHaveBeenCalledTimes(1);
  expect(mockFileLookup).toHaveBeenCalledWith({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: "file-id" }] },
    },
  });
  expect(mockFileRender).toHaveBeenCalledWith(
    expect.objectContaining({
      variant: "default",
      dataSource: "props",
      language: "ru",
      prioritizeImage: true,
    }),
  );
});

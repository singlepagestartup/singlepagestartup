/**
 * BDD Suite: Widget placement rendering.
 * Given: a Widget whose readers have already loaded the placement rows.
 * When: the client or server renders the Widget.
 * Then: each placement reuses its row and saved variant.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Content } from "../content-default/Component";
import { Component as FeatureRow } from "../content-feature-find-row/Component";
import { Component as Widget } from "./Component";
import type { IModel } from "./interface";

const mockLink = { id: "link", variant: "default", orderIndex: 0 };

interface IRelationProps {
  variant: string;
  dataSource?: string;
  data?: typeof mockLink;
  children?: (result: { data: (typeof mockLink)[] }) => React.ReactNode;
}

function mockRelation(props: IRelationProps) {
  if (props.variant === "find") return props.children?.({ data: [mockLink] });
  expect(props.data).toBe(mockLink);
  expect(props.variant).toBe(mockLink.variant);
  return <i data-source={props.dataSource} />;
}

jest.mock("@sps/shared-ui-shadcn", () => ({ TipTap: () => null }));
jest.mock("@sps/shared-ui-shadcn/tiptap/content", () => ({
  TipTapContent: () => null,
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({ cn: () => "" }));
jest.mock(
  "@sps/website-builder/relations/widgets-to-buttons-arrays/frontend/component",
  () => ({ Component: mockRelation }),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-file-storage-module-files/frontend/component",
  () => ({ Component: mockRelation }),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-features/frontend/component",
  () => ({ Component: mockRelation }),
);
jest.mock(
  "@sps/website-builder/relations/widgets-to-sliders/frontend/component",
  () => ({ Component: mockRelation }),
);

it.each([true, false])(
  "reuses every loaded widget relation in its saved variant (isServer=%s)",
  (isServer) => {
    const props = {
      data: { id: "widget" } as IModel,
      language: "en",
      isServer,
    };
    const markup = renderToStaticMarkup(
      <>
        <Widget {...props} variant="default" />
        <Content {...props} variant="content-default" />
        <FeatureRow {...props} variant="content-feature-find-row" />
      </>,
    );
    expect(markup.match(/data-source="props"/g)).toHaveLength(9);
  },
);

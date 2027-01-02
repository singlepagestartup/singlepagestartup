import { fn } from "storybook/test";
import { Component as Attribute } from "../../../attribute";
import { Component as AttributeKey } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
const meta = {
  id: "modules-ecommerce-models-attribute-key-singlepage-store-overview",
  title: "Modules/Ecommerce/Attribute-Key/Singlepage/Store/Overview",
  component: AttributeKey,
  args: {
    variant: "store-overview",
    en: true,
    item: preview.data.attributeKeys[0],
    onEdit: fn(),
    related: (
      <Attribute
        variant="store-values"
        items={preview.data.attributes.filter(
          (a) => a.keyId === preview.data.attributeKeys[0].id,
        )}
        en
        onSelect={fn()}
      />
    ),
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof AttributeKey>,
    { variant: "store-overview" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

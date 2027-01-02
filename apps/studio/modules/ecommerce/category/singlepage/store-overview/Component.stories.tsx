import { fn } from "storybook/test";
import { Component as Category } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { preview } from "../../../../ecommerce/store/shared/preview";
import { Component as Product } from "../../../product";
const meta = {
  id: "modules-ecommerce-models-category-singlepage-store-overview",
  title: "Modules/Ecommerce/Category/Singlepage/Store/Overview",
  component: Category,
  args: {
    variant: "store-overview",
    en: true,
    item: preview.data.categories[0],
    onEdit: fn(),
    gallery: (
      <Product
        variant="gallery"
        embedded
        title={preview.data.categories[0].title}
        images={preview.data.categories[0].photos.map((src) => ({
          src,
          alt: "",
        }))}
      />
    ),
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Category>, { variant: "store-overview" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

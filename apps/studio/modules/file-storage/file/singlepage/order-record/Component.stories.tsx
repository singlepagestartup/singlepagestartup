import { Component as File } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  id: "modules-file-storage-models-file-singlepage-order-record",
  title: "Modules/File-Storage/File/Singlepage/Order/Record",
  component: File,
  args: {
    variant: "order-record",
    en: true,
    id: "receipt-514",
    status: "Issued",
    rows: [
      ["Order", "№ЗК-514"],
      ["Amount", "15,700 RUB"],
    ],
  },
} satisfies Meta<
  Extract<React.ComponentProps<typeof File>, { variant: "order-record" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { MetadataEditor } from "./MetadataEditor";
const meta = {
  id: "shared-metadata-editor",
  title: "Modules/Shared/Metadata editor",
  component: MetadataEditor,
  args: { value: {}, onChange: () => {} },
  render: (args) => {
    const [value, setValue] = useState<Record<string, unknown>>(args.value);
    return <MetadataEditor {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof MetadataEditor>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  args: {
    language: "en",
    showSeo: true,
    value: {
      seo: {
        title: {
          ru: "Серверные и клиентские компоненты Next.js",
          en: "Server and Client Components in Next.js",
        },
        description: {
          ru: "Как разделить загрузку данных и интерактивный интерфейс в приложении на Next.js и React.",
          en: "How to separate data fetching from interactive UI in a Next.js and React application.",
        },
        keywords: {
          ru: ["Next.js", "React", "серверные компоненты", "веб-разработка"],
          en: ["Next.js", "React", "Server Components", "web development"],
        },
      },
      campaign: { source: "blog" },
      attributes: { productType: "deposit", currency: "RUB" },
    },
  },
};
export const WithoutSEO: Story = {
  args: { language: "en", showSeo: false, value: Default.args?.value },
};

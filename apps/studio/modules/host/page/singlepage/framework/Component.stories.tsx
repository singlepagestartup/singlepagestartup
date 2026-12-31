import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Model } from "../..";
import { EditModePreview, previewId } from "./EditMode";

import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as CrmModuleWidget } from "../../../../crm/widget";
import {
  landingArtwork,
  parseCodeFrameworkWebsite,
  productExamplePreviews,
} from "./content";
import text from "./page.md?raw";

const meta = {
  id: "modules-host-models-page-singlepage-framework",
  title: "Modules/Host/Page/Singlepage/Framework/Home",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: { ...{}, variant: "framework" },
} satisfies Meta<
  Extract<React.ComponentProps<typeof Model>, { variant: "framework" }>
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};

const { hero, foundation, handoff, labels } = parseCodeFrameworkWebsite(text);
const external = {
  "data-module": "host",
  "data-relation": "widgets-to-external-widgets",
  "data-variant": "default",
};
const shared = (
  <WebsiteBuilderModuleWidget
    variant="content-cta"
    appearance="primary"
    title={handoff.title}
    description={handoff.paragraphs[1]}
    primaryAction={{
      label: handoff.links[1].text,
      href: handoff.links[1].href,
    }}
  />
);

const examples = (
  <div
    data-module="host"
    data-model="page"
    data-id={previewId(7)}
    data-variant="framework"
    className="@container pb-24"
  >
    <div
      data-module="host"
      data-relation="pages-to-widgets"
      data-variant="default"
      data-id={previewId(6)}
    >
      <div
        data-module="host"
        data-model="widget"
        data-variant="default"
        data-id={previewId(8)}
      >
        <div {...external} data-id={previewId(1)}>
          <WebsiteBuilderModuleWidget
            variant="content-hero"
            appearance="editorial"
            title={hero.title}
            feature={{ label: hero.paragraphs[0] }}
            description={hero.paragraphs[1]}
            mediaSrc={landingArtwork.hero.src}
            mediaAlt={labels["hero-image-alt"]}
            buttons={[
              {
                label: "Посмотреть примеры",
                variant: "primary",
                href: "#examples",
              },
              {
                label: "Задать вопрос",
                variant: "secondary",
                href: "#contact",
              },
            ]}
          />
        </div>
        <div {...external} data-id={previewId(2)}>
          <WebsiteBuilderModuleWidget
            variant="content-showcase"
            id="examples"
            eyebrow={foundation.paragraphs[0]}
            title={foundation.title}
            description={foundation.paragraphs[1]}
            selectorLabel={labels["demo-selector-label"]}
            previewLabel={labels["demo-preview-label"]}
            items={productExamplePreviews.map((preview, index) => ({
              id: preview.id,
              title: foundation.items[index].title,
              description: foundation.items[index].text,
              preview: {
                src: `/module-assets/images/singlepage/generated/framework-example-previews/${preview.name}-hd.jpg`,
                alt: preview.alt,
                width: 340,
                height: preview.height,
              },
            }))}
          />
        </div>
        <div {...external} data-id={previewId(3)} data-widget={previewId(99)}>
          {shared}
        </div>
        <div
          {...external}
          data-id={previewId(4)}
          id="contact"
          className="px-4 py-10"
        >
          <CrmModuleWidget
            variant="form-list-default"
            form={{
              id: "request",
              title: "Задать вопрос",
              description: "Ответим по электронной почте.",
              steps: [
                {
                  id: "contact",
                  title: "Обратная связь",
                  description: "",
                  inputs: [
                    {
                      id: "email",
                      slug: "email",
                      label: "Электронная почта",
                      type: "email",
                      placeholder: "mail@example.com",
                      variant: "text-default",
                    },
                    {
                      id: "question",
                      slug: "question",
                      label: "Вопрос",
                      placeholder: "Что вы хотите узнать?",
                      variant: "textarea-default",
                    },
                  ],
                },
              ],
              submitLabel: "Отправить",
              successLabel: "Пример заполнен. Данные остались в браузере.",
            }}
          />
        </div>
        <div {...external} data-id={previewId(5)} data-widget={previewId(99)}>
          {shared}
        </div>
      </div>
    </div>
  </div>
);

export const EditMode = {
  render: () => <EditModePreview>{examples}</EditModePreview>,
} satisfies Story;
export const EditOnly: Story = {
  render: () => (
    <EditModePreview access="edit-only">{examples}</EditModePreview>
  ),
};
export const DeleteError: Story = {
  render: () => (
    <EditModePreview access="delete-error">{examples}</EditModePreview>
  ),
};

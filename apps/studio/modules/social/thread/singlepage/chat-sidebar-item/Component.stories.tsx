import { Component as Thread } from "../../index";

import { useCallback, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";

function Component() {
  const [selected, setSelected] = useState(false);
  const toggleSelected = useCallback(
    () => setSelected((current) => !current),
    [],
  );
  return (
    <div className="max-w-sm rounded-2xl bg-default p-4 text-default-foreground">
      <Thread
        variant="chat-sidebar-item"
        id="general"
        name="General"
        selected={selected}
        onSelect={toggleSelected}
      />
    </div>
  );
}

const meta = {
  id: "modules-social-models-thread-singlepage-chat-sidebar-item",
  title: "Modules/Social/Thread/Singlepage/chat-sidebar-item",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};

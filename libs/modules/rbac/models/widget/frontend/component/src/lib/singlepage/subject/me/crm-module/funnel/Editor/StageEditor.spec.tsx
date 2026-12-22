/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { OPEN_AI_STAGE_TEXT_DEFAULT } from "@sps/shared-utils/provider-models";
import { StageEditor } from "./StageEditor";
import { StageList } from "./StageList";

function editorProps(): ComponentProps<typeof StageEditor> {
  const stage = {
    id: "confirmation",
    name: "Подтверждение события",
    instruction: "",
    behavior: "external-event" as const,
    defaultAssigneeSubjectId: "agent",
    actions: [],
  };
  return {
    stage,
    options: {
      participants: [{ id: "agent", name: "Алиса", kind: "ai" }],
      canManageEmployees: true,
      employees: [],
      stageModelsByAssignee: {
        agent: { text: ["gpt-6.2-astra"], image: [], decision: [] },
      },
    },
    kind: "individual-service",
    language: "ru",
    employeesUrl: "/ru/shop/employees",
    canSave: true,
    canRemove: true,
    onSave: jest.fn(),
    onRemove: jest.fn(),
    onChange: jest.fn(),
  };
}

it("offers approval-based invoicing on a chat stage following an unpaid preview", () => {
  const props = editorProps();
  const stage = { ...props.stage, behavior: undefined };
  const name = "Выставить счёт после одобрения последнего черновика клиентом";
  const { rerender } = render(<StageEditor {...props} stage={stage} />);
  expect(screen.queryByRole("checkbox", { name })).toBeNull();
  rerender(<StageEditor {...props} stage={stage} canInvoiceOnApproval />);
  fireEvent.click(screen.getByRole("checkbox", { name }));
  expect(props.onChange).toHaveBeenCalledWith({
    output: "chat",
    invoiceAfterResult: true,
  });
  rerender(<StageEditor {...props} stage={{ ...stage, output: "image" }} />);
  expect(screen.queryByRole("checkbox", { name })).toBeNull();
  expect(
    screen.getByRole("checkbox", {
      name: "Выставить счёт после отправки черновика",
    }),
  ).toBeVisible();
});

it("shows the stage name and permits only enabled save and delete actions", () => {
  const props = editorProps();
  const { rerender } = render(<StageEditor {...props} />);
  expect(screen.getByRole("textbox", { name: "Название этапа" })).toHaveValue(
    props.stage.name,
  );
  const actions = screen.getByRole("group", { name: "Действия с этапом" });
  const remove = within(actions).getByRole("button", { name: "Удалить этап" });
  const save = within(actions).getByRole("button", { name: "Сохранить этап" });
  fireEvent.click(save);
  fireEvent.click(remove);
  expect(props.onSave).toHaveBeenCalledTimes(1);
  expect(props.onRemove).toHaveBeenCalledTimes(1);
  rerender(<StageEditor {...props} canSave={false} />);
  expect(save).toBeDisabled();
  fireEvent.click(save);
  expect(props.onSave).toHaveBeenCalledTimes(1);
  expect(remove).toBeEnabled();
  rerender(<StageEditor {...props} onSave={undefined} canRemove={false} />);
  expect(screen.queryByRole("button", { name: "Сохранить этап" })).toBeNull();
  expect(remove).toBeDisabled();
  fireEvent.click(remove);
  expect(props.onRemove).toHaveBeenCalledTimes(1);
});

it("offers no stage skill controls in new or historical stages", () => {
  const props = editorProps();
  const stage = { ...props.stage, behavior: undefined };
  const { rerender } = render(
    <StageEditor {...props} stage={stage} onSave={undefined} />,
  );
  expect(screen.queryByRole("group", { name: "Навыки на этапе" })).toBeNull();
  rerender(
    <StageEditor
      {...props}
      stage={{
        ...stage,
        skillIds: ["5bd2af60-e3f0-4494-a8b1-c645c2369129"],
      }}
    />,
  );
  expect(screen.queryByRole("group", { name: "Навыки на этапе" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));
  expect(props.onSave).toHaveBeenCalledTimes(1);
});

it("displays automatic and fixed model selections and the reasoning control", () => {
  const props = editorProps();
  const { rerender } = render(<StageEditor {...props} />);
  const model = screen.getByRole("button", { name: "Используемая модель" });
  expect(model).toBeVisible();
  expect(model).toHaveTextContent("Авто");
  rerender(
    <StageEditor
      {...props}
      stage={{ ...props.stage, provider: OPEN_AI_STAGE_TEXT_DEFAULT }}
    />,
  );
  const fixedModel = screen.getByRole("button", { name: "Используемая модель" });
  expect(fixedModel).toBeVisible();
  expect(fixedModel).toHaveTextContent("GPT-6.2 Astra");
  expect(screen.getByRole("button", { name: "Режим рассуждения" })).toBeVisible();
});

it("keeps provider-qualified model IDs and shows an unavailable saved model", () => {
  const props = editorProps();
  const oldModelId = "gpt-image-2.5-flare-2026-09-08";
  const selectedModelId = "openai/gpt-image-2.6-flare";
  render(
    <StageEditor
      {...props}
      options={{
        ...props.options,
        stageModelsByAssignee: {
          agent: { text: [], image: [selectedModelId], decision: [] },
        },
      }}
      stage={{
        ...props.stage,
        behavior: undefined,
        output: "image",
        provider: { modelId: oldModelId },
      }}
    />,
  );
  const picker = screen.getByRole("button", { name: "Используемая модель" });
  expect(picker).toHaveTextContent(oldModelId);
  expect(picker).toHaveTextContent("Модель недоступна");
  fireEvent.click(picker);
  expect(
    screen.queryByRole("button", { name: /GPT-Image-2\.5 Flare/ }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", {
      name: /GPT-Image-2\.6 Flare.*OpenRouter.*openai\/gpt-image-2\.6-flare/,
    }),
  );

  expect(props.onChange).toHaveBeenCalledWith({
    provider: { modelId: selectedModelId },
  });
});

it("announces the destination when reordering stages by keyboard and allows stage selection", () => {
  const props = editorProps();
  const onMove = jest.fn();
  const onSelect = jest.fn();
  render(
    <StageList
      stages={[
        props.stage,
        { id: "delivery", name: "Доставка", instruction: "", actions: [] },
      ]}
      selectedId={props.stage.id}
      disabled={false}
      onMove={onMove}
      onSelect={onSelect}
      onAdd={jest.fn()}
    />,
  );
  const firstHandle = screen.getByRole("button", {
    name: `Изменить позицию этапа «${props.stage.name}»`,
  });
  const deliveryHandle = screen.getByRole("button", {
    name: "Изменить позицию этапа «Доставка»",
  });
  fireEvent.keyDown(firstHandle, { key: "ArrowDown" });
  expect(onMove).toHaveBeenLastCalledWith(props.stage.id, "delivery");
  expect(screen.getByText(`${props.stage.name}. Позиция 2 из 2.`)).toBeInTheDocument();
  fireEvent.keyDown(deliveryHandle, { key: "ArrowUp" });
  expect(onMove).toHaveBeenLastCalledWith("delivery", props.stage.id);
  expect(screen.getByText("Доставка. Позиция 1 из 2.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Доставка" }));
  expect(onSelect).toHaveBeenCalledWith("delivery");
  expect(screen.queryByRole("group", { name: /Действия с этапом/ })).toBeNull();
});

it("allows editing an unsaved stage but only moves persisted stages in an existing funnel", () => {
  const props = editorProps();
  const onMove = jest.fn();
  const onSelect = jest.fn();
  const draft = { id: "draft", name: "Черновик", instruction: "", actions: [] };
  const delivery = {
    id: "delivery",
    name: "Доставка",
    instruction: "",
    actions: [],
  };
  const common = {
    stages: [props.stage, delivery, draft],
    selectedId: props.stage.id,
    disabled: false,
    onMove,
    onSelect,
    onAdd: jest.fn(),
  };
  const { rerender } = render(
    <StageList
      {...common}
      savedStageIds={new Set([props.stage.id, delivery.id])}
    />,
  );
  const draftButton = screen.getByRole("button", { name: draft.name });
  const draftHandle = screen.getByRole("button", {
    name: "Изменить позицию этапа «Черновик»",
  });
  expect(draftHandle).toBeDisabled();
  fireEvent.click(draftButton);
  expect(onSelect).toHaveBeenCalledWith(draft.id);
  const handle = screen.getByRole("button", {
    name: "Изменить позицию этапа «Доставка»",
  });
  fireEvent.keyDown(handle, { key: "ArrowDown" });
  expect(onMove).not.toHaveBeenCalled();
  expect(screen.queryByText("Доставка. Позиция 3 из 3.")).toBeNull();
  fireEvent.keyDown(
    screen.getByRole("button", {
      name: `Изменить позицию этапа «${props.stage.name}»`,
    }),
    { key: "ArrowDown" },
  );
  expect(onMove).toHaveBeenCalledWith(props.stage.id, delivery.id);
  expect(screen.getByText(`${props.stage.name}. Позиция 2 из 3.`)).toBeVisible();
  onMove.mockClear();
  const original = Object.getOwnPropertyDescriptor(
    document,
    "elementFromPoint",
  );
  let pointerTarget = draftButton;
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => pointerTarget,
  });
  Object.defineProperty(handle, "setPointerCapture", {
    configurable: true,
    value: jest.fn(),
  });
  const drag = () => {
    for (const type of ["pointerdown", "pointermove", "pointerup"]) {
      fireEvent(
        handle,
        Object.assign(new MouseEvent(type, { bubbles: true, button: 0 }), {
          isPrimary: true,
          pointerId: 1,
        }),
      );
    }
  };
  try {
    drag();
    expect(onMove).not.toHaveBeenCalled();
    expect(screen.getByText(`${props.stage.name}. Позиция 2 из 3.`)).toBeVisible();
    pointerTarget = screen.getByRole("button", { name: props.stage.name });
    drag();
    expect(onMove).toHaveBeenCalledWith(delivery.id, props.stage.id);
    expect(screen.getByText("Доставка. Позиция 1 из 3.")).toBeVisible();
  } finally {
    if (original) Object.defineProperty(document, "elementFromPoint", original);
    else Reflect.deleteProperty(document, "elementFromPoint");
  }
  rerender(<StageList {...common} />);
  expect(draftHandle).toBeEnabled();
  fireEvent.keyDown(draftHandle, { key: "ArrowUp" });
  expect(onMove).toHaveBeenLastCalledWith(draft.id, delivery.id);
  expect(screen.getByText("Черновик. Позиция 2 из 3.")).toBeVisible();
});

it("enables and clears reminder settings while keeping the expected event", () => {
  const props = editorProps();
  const stage = {
    ...props.stage,
    behavior: undefined,
    output: "image" as const,
  };
  const { rerender } = render(
    <StageEditor {...props} stage={stage} />,
  );
  expect(
    screen.queryByText(/фотографии для обложки|обложка товара по брифу/i),
  ).toBeNull();
  const toggle = screen.getByRole("checkbox", {
    name: "Напоминать, если клиент не ответил",
  });
  const deadline = screen.getByRole("spinbutton", { name: "Срок ожидания, ч" });
  expect(deadline).toBeVisible();
  expect(deadline).toBeDisabled();
  expect(
    screen.getByRole("textbox", { name: "Напоминания через, ч" }),
  ).toBeDisabled();
  fireEvent.click(toggle);
  const patch = (props.onChange as jest.Mock).mock.lastCall[0];
  expect(patch.waiting.expectedEvent).toBe("message");
  rerender(<StageEditor {...props} stage={{ ...stage, ...patch }} />);
  expect(deadline).toBeEnabled();
  expect(deadline).toHaveValue(48);
  const schedule = screen.getByRole("textbox", { name: "Напоминания через, ч" });
  expect(schedule).toBeEnabled();
  expect(schedule).toHaveValue("12, 24");
  fireEvent.click(toggle);
  const withoutReminders = (props.onChange as jest.Mock).mock.lastCall[0];
  expect(withoutReminders).toStrictEqual({
    waiting: {
      expectedEvent: "message",
      reminderSeconds: [],
      deadlineSeconds: undefined,
      silenceOutcome: undefined,
    },
  });
  rerender(
    <StageEditor {...props} stage={{ ...stage, ...withoutReminders }} />,
  );
  expect(toggle).not.toBeChecked();
  expect(deadline).toBeDisabled();
  expect(
    screen.getByRole("textbox", { name: "Напоминания через, ч" }),
  ).toBeDisabled();
  expect(screen.getByText("Задача остаётся открытой")).toBeVisible();
});

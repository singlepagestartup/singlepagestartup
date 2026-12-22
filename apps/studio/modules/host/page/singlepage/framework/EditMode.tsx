import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { FloatingToolbar } from "@sps/shared-ui-shadcn/floating-toolbar";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Component as Page } from "../..";
import { Icon, kit } from "./primitives";

export const previewId = (index: number) =>
  index.toString(16).padStart(8, "0") + "-19ab-410f-9350-196000000001";
interface ITarget {
  node: HTMLElement;
  id: string;
  name: string;
  label: string;
  variant: string;
  relation: boolean;
}

// Studio models have no stored links. A nested link uses its child's visible box.
const links: Record<string, string> = {
  "buttons-array": "widgets-to-buttons-arrays",
  button: "buttons-arrays-to-buttons",
  feature: "widgets-to-features",
  form: "widgets-to-forms",
  step: "forms-to-steps",
  input: "steps-to-inputs",
};
const selector = "[data-model]:not([data-module=shared]),[data-relation]";
export function previewTargets(root: ParentNode): ITarget[] {
  const elements = [...root.querySelectorAll<HTMLElement>(selector)];
  const active = elements.find((node) =>
    node.querySelector(":scope > [aria-pressed=true]"),
  );
  return elements.flatMap((node) => {
    if (node.closest("[hidden]")) return [];
    const { module, model, relation, variant } = node.dataset;
    const source = variant === "preview-scroll" ? (active ?? node) : node;
    const key = elements.indexOf(source) + 10;
    const label =
      (source.querySelector("h1,h2,button") ?? source).textContent
        ?.trim()
        .slice(0, 55) ?? "";
    const target: ITarget = {
      node,
      id:
        node.dataset.id ?? node.parentElement?.dataset.widget ?? previewId(key),
      name: `${module} / ${model ?? relation}`,
      label,
      variant: variant ?? "default",
      relation: !!relation,
    };
    const link = model && links[model];
    if (!link || variant === "control") return [target];
    const placement = {
      ...target,
      id: previewId(key + 100),
      name: `${module} / ${link}`,
      relation: true,
      variant: "default",
    };
    return [target, placement];
  });
}

const panel =
  "rounded-xl border border-border bg-background text-foreground shadow-lg";
const action = "rounded-lg px-3 py-2 font-medium hover:bg-muted";
const primary =
  "rounded-lg bg-primary px-3 py-2 font-semibold text-primary-foreground hover:brightness-95";
type Access = "full" | "edit-only" | "delete-error";

interface IPreviewProps {
  access?: Access;
  children: React.ReactNode;
}
export function EditModePreview({ access = "full", children }: IPreviewProps) {
  const page = useRef<HTMLDivElement>(null);
  const menu = useId();
  const toggleButton = useRef<HTMLButtonElement>(null);
  const [admin, setAdmin] = useState(false);
  const [records, setRecords] = useState<ITarget[]>([]);
  const [selected, select] = useState<ITarget>();
  const [pinned, pin] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const enabled = records.length > 0;
  function clear() {
    select(undefined);
    pin(false);
    toggleButton.current?.focus({ preventScroll: true });
  }
  function toggle() {
    clear();
    setAdmin(false);
    setRecords(enabled ? [] : previewTargets(page.current!));
  }
  function prevent(event: React.SyntheticEvent) {
    if (enabled) event.preventDefault();
  }
  function pick(node: EventTarget, lock: boolean) {
    const owner = (node as Element).closest(selector);
    const target = records.find((item) => item.node === owner);
    select(target);
    pin(lock);
  }
  return (
    <div
      lang="ru"
      onKeyDown={(event) => {
        if (
          event.key !== "Escape" ||
          !enabled ||
          event.defaultPrevented ||
          event.currentTarget.querySelector(":popover-open")
        )
          return;
        selected ? clear() : toggle();
      }}
    >
      <div
        ref={page}
        onPointerOver={(event) => {
          if (enabled && !pinned && event.pointerType !== "touch")
            pick(event.target, false);
        }}
        onMouseDownCapture={prevent}
        onClickCapture={(event) => {
          if (!enabled) return;
          event.stopPropagation();
          event.preventDefault();
          pick(event.target, true);
        }}
        onBeforeInputCapture={prevent}
        onSubmitCapture={prevent}
      >
        {children}
      </div>
      {selected && (
        <Selection
          target={selected}
          pinned={pinned}
          records={records}
          access={access}
          values={values}
          hold={() => pin(true)}
          clear={clear}
          choose={(item) => {
            select(item);
            pin(true);
            item.node.scrollIntoView({ block: "nearest" });
          }}
          save={(value) => setValues({ ...values, [selected.id]: value })}
          remove={() => {
            for (const item of records)
              if (item.id === selected.id) item.node.hidden = true;
            setRecords(previewTargets(page.current!));
            clear();
          }}
        />
      )}
      {admin && (
        <div
          className={`${panel} fixed inset-x-3 top-3 bottom-20 z-30 overflow-auto p-4`}
        >
          <Page variant="composition" />
        </div>
      )}
      <FloatingToolbar label="Администрирование" language="ru">
        <button
          ref={toggleButton}
          aria-pressed={enabled}
          onClick={toggle}
          onKeyDown={(event) => {
            if (enabled && event.key === "ArrowDown") {
              event.preventDefault();
              select(
                records.find((item) => item.variant === "content-hero") ??
                  records[0],
              );
              pin(true);
            }
          }}
          className="flex items-center gap-2 rounded-full px-3 py-2 font-medium hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          <Icon name="pencil-simple" className="size-4" />
          Edit
        </button>
        <span className="h-5 border-l border-border" />
        <button
          popoverTarget={menu}
          className="flex items-center gap-2 rounded-full px-3 py-2 font-medium hover:bg-muted"
        >
          Admin <Icon name="caret-down" className="size-4" />
        </button>
        <div
          id={menu}
          popover="auto"
          className={`${panel} fixed inset-auto m-0 w-40 p-1 text-sm`}
          onToggle={(event) => {
            const list = event.currentTarget;
            if (!list.matches(":popover-open")) return;
            const bar = list.parentElement!.getBoundingClientRect();
            list.style.left = Math.max(8, bar.right - list.offsetWidth) + "px";
            list.style.top =
              (bar.top > list.offsetHeight + 16
                ? bar.top - list.offsetHeight - 8
                : bar.bottom + 8) + "px";
          }}
        >
          <button
            popoverTarget={menu}
            popoverTargetAction="hide"
            aria-expanded={admin}
            className={`${action} w-full text-left`}
            onClick={() => {
              if (enabled) toggle();
              setAdmin(!admin);
            }}
          >
            Admin V1
          </button>
          <a
            className={`${action} flex items-center justify-between`}
            target="_top"
            href="/?path=/story/modules-host-models-page-singlepage-admin-v2-table--default"
          >
            Admin V2
            <Icon name="arrow-up-right" className="size-4" />
          </a>
        </div>
      </FloatingToolbar>
    </div>
  );
}

interface ISelectionProps {
  target: ITarget;
  pinned: boolean;
  records: ITarget[];
  values: Record<string, string>;
  access: Access;
  hold(): void;
  clear(): void;
  choose(item: ITarget): void;
  save(value: string): void;
  remove(): void;
}

function Selection({
  target,
  pinned,
  records,
  values,
  access,
  hold,
  clear,
  choose,
  save,
  remove,
}: ISelectionProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(false);
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState(() => target.node.getBoundingClientRect());
  const picker = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (pinned && !open && !form)
      picker.current?.focus({ preventScroll: true });
  }, [target, pinned, open, form]);
  useLayoutEffect(() => {
    const measure = () => setBox(target.node.getBoundingClientRect());
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target.node);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [target]);
  const branch = records
    .filter((item) => item !== target && item.node.contains(target.node))
    .reverse();
  const options = [
    target,
    ...branch,
    ...records.filter((item) => !item.node.contains(target.node)),
  ];
  const value =
    values[target.id] ??
    (target.relation
      ? records.filter((item) => item.name === target.name).indexOf(target)
      : target.label);
  const left = Math.max(2, box.left - 3);
  const outline = { width: "100%", height: "100%", rx: 6 };
  const width = Math.min(innerWidth - 2, box.right + 3) - left;
  const top = box.top < 0 ? box.top - 3 : Math.max(2, box.top - 3);
  const height = box.bottom + 3 - top;
  const impact = target.relation
    ? "Исчезнет только эта привязка. Обе модели сохранятся."
    : "Запись исчезнет из всех мест, где она используется.";
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(String(new FormData(event.currentTarget).get("value")));
    setForm(false);
  }
  return (
    <>
      <svg
        aria-hidden
        className="pointer-events-none fixed z-20 overflow-visible fill-none"
        style={{ left, top }}
        width={width}
        height={height}
      >
        <g strokeDasharray="8 7" strokeLinecap="round">
          <rect
            {...outline}
            strokeWidth="4"
            className="stroke-[color:var(--editor-edge,#18232A)]"
          />
          <rect
            {...outline}
            strokeWidth="2.5"
            className="stroke-[color:var(--editor-lime,#BFEF61)]"
          />
        </g>
      </svg>
      <div
        lang="en"
        className={`${panel} fixed z-30 flex w-max max-w-[min(26rem,100vw-1rem)] items-stretch gap-1 p-1 text-xs`}
        style={{
          right: Math.max(
            8,
            Math.min(innerWidth - 424, innerWidth - box.right),
          ),
          top: Math.max(8, box.top - (height < 140 ? 62 : 20)),
        }}
      >
        <Popover.Root
          open={open}
          onOpenChange={(state) => {
            hold();
            setOpen(state);
          }}
        >
          <Popover.Trigger
            ref={picker}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left hover:bg-muted"
          >
            <Icon name={target.relation ? "link" : "cube"} className="size-4" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {target.name}{" "}
              <span className="text-muted-foreground">
                {target.relation ? "relation" : "model"} · {target.variant}
              </span>
            </span>
            <Icon name="caret-down" className="size-4" />
          </Popover.Trigger>
          <Popover.Content
            align="end"
            sideOffset={8}
            collisionPadding={8}
            className={`${panel} z-50 w-96 max-w-[calc(100vw-1rem)] p-2 text-xs`}
          >
            <Command label="Choose a model or relation">
              <Command.Input
                placeholder="Name, variant or UUID"
                className="w-full border-b border-border p-3"
              />
              <Command.List className="max-h-[min(18rem,40vh)] overflow-auto">
                <Command.Empty className="p-3">No matches</Command.Empty>
                {options.map((item) => {
                  const kind = item.relation ? "relation" : "model";
                  const placement =
                    item.variant === "content-cta"
                      ? item.node.parentElement?.dataset.id?.slice(0, 8)
                      : undefined;
                  const label = item.relation
                    ? item.label
                    : (values[item.id] ?? item.label);
                  const key = `${item.id}-${item.node.dataset.variant}-${placement ?? item.variant}`;
                  return (
                    <Command.Item
                      key={key}
                      value={`${key} ${item.name} ${kind} ${item.variant} ${label}`}
                      onSelect={() => {
                        setOpen(false);
                        choose(item);
                      }}
                      className="cursor-pointer rounded-lg p-2 data-[selected=true]:bg-muted"
                    >
                      {item === target && "✓ "}
                      {item.name} · {kind} · {item.variant}
                      <span className="block text-muted-foreground">
                        {label} · {item.id.slice(0, 8)}
                        {placement && ` · placement ${placement}`}
                      </span>
                    </Command.Item>
                  );
                })}
              </Command.List>
            </Command>
          </Popover.Content>
        </Popover.Root>
        <Dialog.Root
          open={form}
          onOpenChange={(state) => {
            hold();
            setForm(state);
            setFailed(false);
          }}
        >
          <Dialog.Trigger className={primary}>Edit</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-default/60" />
            <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-3xl flex-col gap-5 overflow-auto bg-background p-6 text-foreground">
              <Dialog.Close
                aria-label="Закрыть"
                className="absolute right-4 top-4"
              >
                <Icon name="x" />
              </Dialog.Close>
              <Dialog.Title className="pr-8 text-lg font-semibold">
                {target.name}
              </Dialog.Title>
              <Dialog.Description className="break-all font-mono text-sm">
                {target.id}
              </Dialog.Description>
              {!target.relation && (
                <p>Изменения затронут все размещения этой записи.</p>
              )}
              <form className="flex grow flex-col gap-4" onSubmit={submit}>
                <label>
                  {target.relation ? "Order index" : "Admin title"}
                  <input
                    type={target.relation ? "number" : "text"}
                    className={kit.field}
                    name="value"
                    defaultValue={value}
                    required
                  />
                </label>
                <label>
                  Variant
                  <input
                    className={kit.field}
                    value={target.variant}
                    readOnly
                  />
                </label>
                {failed && (
                  <p role="alert" className="text-destructive">
                    Право на удаление отозвано. Запись осталась на странице.
                  </p>
                )}
                <div className="mt-auto flex justify-end gap-3 border-t border-border pt-4">
                  {access !== "edit-only" && (
                    <AlertDialog.Root>
                      <AlertDialog.Trigger
                        type="button"
                        className="mr-auto text-destructive"
                      >
                        Удалить
                      </AlertDialog.Trigger>
                      <AlertDialog.Portal>
                        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-default/60" />
                        <AlertDialog.Content
                          className={`${panel} fixed inset-4 z-50 m-auto h-fit max-w-md space-y-4 p-5`}
                        >
                          <AlertDialog.Title className="font-semibold">
                            Удалить {target.name}?
                          </AlertDialog.Title>
                          <p className="break-all font-mono text-sm">
                            {target.id}
                          </p>
                          <AlertDialog.Description>
                            {impact}
                          </AlertDialog.Description>
                          <div className="flex justify-end gap-3">
                            <AlertDialog.Cancel className={action}>
                              Отмена
                            </AlertDialog.Cancel>
                            <AlertDialog.Action
                              className="rounded-lg bg-destructive px-3 text-destructive-foreground"
                              onClick={() =>
                                access === "delete-error"
                                  ? setFailed(true)
                                  : remove()
                              }
                            >
                              Удалить
                            </AlertDialog.Action>
                          </div>
                        </AlertDialog.Content>
                      </AlertDialog.Portal>
                    </AlertDialog.Root>
                  )}
                  <button className={kit.button}>Save Changes</button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <button aria-label="Clear selection" onClick={clear}>
          <Icon name="x" className="size-4" />
        </button>
      </div>
    </>
  );
}

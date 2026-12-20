"use client";

import { memo, useMemo, useState, useCallback, type Ref } from "react";
import { Box, Check, ChevronDown, Link2, Pencil, X } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@sps/shared-ui-shadcn";
import {
  editorChoices,
  type IEditorChoice,
  type IEditorTarget,
} from "@sps/shared-frontend-client-utils";

interface IPickerProps {
  triggerRef: Ref<HTMLButtonElement>;
  target: IEditorTarget;
  root: HTMLElement;
  pinned: boolean;
  editable: boolean;
  onChoose: (choice: IEditorChoice) => void;
  onEdit: () => void;
  onClear: () => void;
  onPin: () => void;
}

interface IChoiceProps {
  item: IEditorChoice;
  selected: boolean;
  onChoose: IPickerProps["onChoose"];
}
const indentation = ["pl-2", "pl-3", "pl-4", "pl-5", "pl-6", "pl-7"];
const groups = [
  ["branch", "Selected branch"],
  ["parents", "Parent records"],
  ["page", "Other records on the page"],
] as const;
const Choice = memo(function Choice({
  item,
  selected,
  onChoose,
}: IChoiceProps) {
  const choose = useCallback(() => onChoose(item), [item, onChoose]);
  const { kind, module, name, id, variant, label, instance } = item;
  const Icon = kind === "relation" ? Link2 : Box;
  return (
    <CommandItem
      title={id}
      value={[module, name, kind, variant, id, label, instance].join(" ")}
      onSelect={choose}
      className={`cursor-pointer gap-2 ${item.group === "parents" ? "" : indentation[Math.min(item.depth, indentation.length - 1)]}`}
    >
      <Icon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate">
          {module} / <b>{name}</b>
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {[
            kind,
            variant,
            item.repeated ? "#" + instance : "",
            id.slice(0, 8),
            label,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      {selected && <Check className="size-4 shrink-0" />}
    </CommandItem>
  );
});

function Choices({ root, target, onChoose }: IPickerProps) {
  const options = useMemo(() => editorChoices(root, target), [root, target]);
  return (
    <Command label="Choose a model or relation">
      <CommandInput autoFocus placeholder="Module, record or ID" />
      <CommandList className="max-h-[min(42dvh,20rem)]">
        <CommandEmpty>No matches</CommandEmpty>
        {groups.map(([group, heading]) => (
          <CommandGroup key={group} heading={heading}>
            {options
              .filter((item) => item.group === group)
              .map((item) => (
                <Choice
                  key={[
                    item.module,
                    item.kind,
                    item.name,
                    item.id,
                    item.instance,
                  ].join("/")}
                  item={item}
                  selected={target.node === item.node}
                  onChoose={onChoose}
                />
              ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}

export function Picker(props: IPickerProps) {
  const [open, setOpen] = useState(false);
  const { target, pinned, editable } = props;
  const Icon = target.kind === "relation" ? Link2 : Box;
  const label = target.module + " / " + target.name;
  const { onChoose } = props;
  const choose = useCallback(
    (item: IEditorChoice) => {
      setOpen(false);
      onChoose(item);
    },
    [onChoose],
  );
  return (
    <div
      lang="en"
      className="flex max-w-[calc(100vw-12px)] items-center gap-1 rounded-xl border border-border bg-background p-1 text-[13px] text-foreground shadow-md"
    >
      <Popover
        open={open}
        onOpenChange={(value) => {
          if (value) props.onPin();
          setOpen(value);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            ref={props.triggerRef}
            aria-label={[
              "Choose a model or relation",
              label,
              target.kind,
              target.variant,
              target.id,
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            <Icon className="size-4 shrink-0" />
            <span className="min-w-0 break-words leading-4 sm:max-w-96">
              <span>{target.module} / </span>
              <strong className="font-semibold">{target.name}</strong>
              <span className="text-muted-foreground">
                {" "}
                {[target.kind, target.variant].filter(Boolean).join(" · ")}
              </span>
            </span>
            <ChevronDown className="size-3 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          lang="en"
          align="end"
          collisionPadding={8}
          className="w-[min(26rem,calc(100vw-1rem))] overflow-hidden p-0"
          onEscapeKeyDown={(e) => e.stopPropagation()}
        >
          <Choices {...props} onChoose={choose} />
        </PopoverContent>
      </Popover>
      <button
        type="button"
        onClick={props.onEdit}
        disabled={!editable}
        title={editable ? undefined : "Form unavailable"}
        className="flex shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 font-medium text-primary-foreground hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Pencil className="size-3.5" /> Edit
      </button>
      {pinned && (
        <button
          type="button"
          onClick={props.onClear}
          aria-label="Clear selection"
          className="shrink-0 rounded-lg p-1.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

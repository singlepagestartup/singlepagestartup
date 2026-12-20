"use client";

import {
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  editorTarget,
  editorChoices,
  isCurrentEditorTarget,
  type IEditorTarget,
} from "@sps/shared-frontend-client-utils";
import { Outline } from "./Outline";
import { Picker } from "./Picker";
import type { IVisualEditorProps } from "./interface";

interface ISelection {
  target: IEditorTarget;
  pinned: boolean;
  editing?: boolean;
}

export function VisualEditor({
  root,
  language,
  onExit,
  onRefresh,
  supports,
  renderForm,
}: IVisualEditorProps) {
  const [selection, setSelection] = useState<ISelection>();
  const keyboard = useRef<HTMLButtonElement>(null);
  const focusPicker = useRef(false);
  const pin = useCallback(
    () =>
      setSelection((prev) =>
        prev && !prev.pinned ? { ...prev, pinned: true } : prev,
      ),
    [],
  );
  const clear = useCallback(() => setSelection(undefined), []);
  const { target, pinned, editing } = selection ?? {};

  useLayoutEffect(() => {
    // Stretched links use a pseudo-element over the whole card. Let the
    // browser hit the actual record under it while editing.
    const classes = [
      "[&_*::before]:pointer-events-none",
      "[&_*::after]:pointer-events-none",
    ].filter((name) => !root.classList.contains(name));
    root.classList.add(...classes);
    return () => root.classList.remove(...classes);
  }, [root]);

  useEffect(() => {
    if (target && focusPicker.current && !editing) {
      keyboard.current?.focus({ preventScroll: true });
      focusPicker.current = false;
    }
  }, [target, editing, pinned]);

  useLayoutEffect(() => {
    let lastHit: EventTarget | null = null;
    function point(event: PointerEvent) {
      if (pinned || event.pointerType === "touch" || event.target === lastHit)
        return;
      lastHit = event.target;
      const item = editorTarget(root, event.target);
      if (target?.node === item?.node && target?.box === item?.box) return;
      setSelection(item && { target: item, pinned: false });
    }
    function block(event: Event) {
      if (!(event.target instanceof Node) || !root.contains(event.target))
        return;
      event.stopImmediatePropagation();
      if (
        event.type !== "pointerdown" ||
        (event as PointerEvent).pointerType !== "touch"
      )
        event.preventDefault();
      if (!editing && event.type === "click") {
        const item = editorTarget(root, event.target);
        setSelection(item && { target: item, pinned: true });
      }
    }
    function keys(e: KeyboardEvent) {
      if (editing || e.defaultPrevented || e.isComposing) return;
      if (e.key === "Escape") {
        if (
          document.querySelector(
            "[role=dialog][data-state=open], [role=menu][data-state=open]",
          )
        )
          return;
        if (target) clear();
        else onExit();
        return;
      }
      if (!(e.target instanceof Element) || !root.contains(e.target)) return;
      if (e.key === "Tab" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.key !== "Enter" &&
        e.key !== " " &&
        !e.target.closest(
          "input,textarea,select,[contenteditable=true],[role=combobox]",
        )
      )
        return;
      if (e.key === "PageDown" || e.key === "PageUp") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Enter" || e.key === " ") {
        const item = editorTarget(root, e.target);
        if (item) {
          focusPicker.current = true;
          setSelection({ target: item, pinned: true });
        }
      }
    }
    const blocked = [
      "pointerdown",
      "mousedown",
      "click",
      "dblclick",
      "auxclick",
      "submit",
      "beforeinput",
      "contextmenu",
      "dragstart",
    ];
    root.addEventListener("pointermove", point, true);
    for (const action of blocked) window.addEventListener(action, block, true);
    window.addEventListener("keydown", keys, true);
    return () => {
      root.removeEventListener("pointermove", point, true);
      for (const action of blocked)
        window.removeEventListener(action, block, true);
      window.removeEventListener("keydown", keys, true);
    };
  }, [root, pinned, editing, target, onExit, clear]);

  useEffect(() => {
    if (!target) return;
    const observer = new MutationObserver(() => {
      if (!isCurrentEditorTarget(root, target)) clear();
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "hidden",
        "data-id",
        "data-model",
        "data-relation",
        "data-module",
        "data-variant",
      ],
    });
    return () => observer.disconnect();
  }, [root, target, clear]);

  function chooseFirst() {
    const first = editorChoices(root)[0];
    if (first) {
      focusPicker.current = true;
      setSelection({ target: first, pinned: true });
    }
  }

  return (
    <>
      <button
        type="button"
        lang="en"
        className="sr-only focus:not-sr-only focus:fixed focus:right-4 focus:bottom-20 focus:z-40 focus:rounded-lg focus:bg-background focus:p-3 focus:text-foreground"
        onClick={chooseFirst}
      >
        Select a page block
      </button>
      {target && !editing && (
        <Outline box={target.box}>
          <Picker
            triggerRef={keyboard}
            target={target}
            root={root}
            pinned={!!pinned}
            editable={supports(target)}
            onPin={pin}
            onClear={clear}
            onChoose={(item) => {
              if (!isCurrentEditorTarget(root, item)) {
                clear();
                return;
              }
              setSelection({ target: item, pinned: true });
              const rect = item.box.getBoundingClientRect();
              if (rect.top < 0 || rect.bottom > window.innerHeight)
                item.box.scrollIntoView({
                  block: "nearest",
                  behavior: "instant",
                });
            }}
            onEdit={() => {
              if (!isCurrentEditorTarget(root, target)) {
                clear();
                return;
              }
              setSelection({ target, pinned: true, editing: true });
            }}
          />
        </Outline>
      )}
      {target &&
        editing &&
        renderForm({
          record: target,
          language,
          onClose: () => {
            focusPicker.current = true;
            setSelection(
              isCurrentEditorTarget(root, target)
                ? { target, pinned: true }
                : undefined,
            );
          },
          onSaved: () => {
            clear();
            onRefresh();
          },
          onDeleted: () => {
            clear();
            onRefresh(target);
          },
        })}
    </>
  );
}

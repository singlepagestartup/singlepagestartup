import type { DOMWindow } from "jsdom";
import type { fireEvent } from "@testing-library/react/pure";

// When another suite imports React DOM before JSDOM, React keeps its legacy
// input listener. Install the event aliases only on this test's document.
export function prepareTextInputs(window: DOMWindow) {
  for (const element of [window.HTMLInputElement, window.HTMLTextAreaElement]) {
    Object.assign(element.prototype, {
      attachEvent: window.EventTarget.prototype.addEventListener,
      detachEvent: window.EventTarget.prototype.removeEventListener,
    });
  }
}

export function enterText(
  events: typeof fireEvent,
  field: HTMLElement,
  value: string,
) {
  field.focus();
  events.input(field, { target: { value } });
  events.keyUp(field);
}

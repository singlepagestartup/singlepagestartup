import { Button } from "@sps/shared-ui-shadcn";
import type { readOrderCheckoutButtons } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";

export type OrderMessageKeyboardRows = NonNullable<
  ReturnType<typeof readOrderCheckoutButtons>
>;

interface IProps {
  rows: OrderMessageKeyboardRows;
  onSelect: (value: string) => void;
  disabled?: boolean;
  error?: string;
  fullWidth?: boolean;
  pending?: { value: string; label: string };
}

export function OrderMessageKeyboard(props: IProps) {
  return (
    <div className="mt-3 grid gap-2">
      {props.rows.map((row) => (
        <div
          key={JSON.stringify(
            row.map((button) =>
              "url" in button ? button.url : button.callback_data,
            ),
          )}
          className={props.fullWidth ? "grid gap-2" : "flex flex-wrap gap-2"}
        >
          {row.map((button) =>
            "url" in button ? (
              <Button key={button.url} asChild>
                <a href={button.url}>{button.text}</a>
              </Button>
            ) : (
              <Button
                key={button.callback_data}
                type="button"
                variant="outline"
                className={
                  props.fullWidth
                    ? "h-auto min-h-9 w-full justify-start whitespace-normal text-left"
                    : undefined
                }
                disabled={props.disabled}
                aria-busy={
                  props.pending?.value === button.callback_data || undefined
                }
                onClick={() => props.onSelect(button.callback_data)}
              >
                {props.pending?.value === button.callback_data
                  ? props.pending.label
                  : button.text}
              </Button>
            ),
          )}
        </div>
      ))}
      {props.error && (
        <p role="alert" className="text-sm text-destructive">
          {props.error}
        </p>
      )}
    </div>
  );
}

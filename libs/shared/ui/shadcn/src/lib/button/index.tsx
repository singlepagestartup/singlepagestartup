import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@sps/shared-frontend-client-utils/cn";

const buttonVariants = cva(
  "inline-flex w-full items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background enabled:cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 transition-[color,background-color,border-color,filter] duration-150 ease-in-out motion-reduce:transition-none",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:brightness-95 active:brightness-90",
        primary:
          "bg-primary text-primary-foreground hover:brightness-95 active:brightness-90",
        destructive:
          "bg-destructive text-destructive-foreground hover:brightness-95 active:brightness-90 focus-visible:ring-destructive",
        "destructive-ghost":
          "text-muted-foreground hover:bg-destructive hover:text-destructive-foreground focus-visible:bg-destructive focus-visible:text-destructive-foreground focus-visible:ring-destructive active:brightness-90",
        outline:
          "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-foreground/8 hover:text-foreground active:bg-foreground/15 focus-visible:bg-foreground/8",
        locale: "hover:bg-accent hover:text-accent-foreground",
        link: "w-fit text-foreground underline-offset-4 hover:underline focus-visible:underline active:decoration-2",
        reset: "p-0 text-input hover:text-destructive",
      },
      size: {
        default: "py-2 px-4",
        sm: "py-1 rounded-md px-3",
        lg: "py-3 rounded-md px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(
          buttonVariants({ variant, size }),
          variant === "link" &&
            !size &&
            "min-h-6 w-fit p-0 pointer-coarse:min-h-11",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-sm font-extrabold tracking-wide transition-all duration-100 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-sky text-white border-2 border-sky-lip border-b-4 hover:bg-sky-hover active:translate-y-[2px] active:border-b-2",
        accent:
          "bg-accent text-accent-foreground border-2 border-accent-lip border-b-4 hover:bg-accent-hover active:translate-y-[2px] active:border-b-2",
        secondary:
          "bg-surface text-foreground border-2 border-border border-b-4 hover:bg-surface-muted active:translate-y-[2px] active:border-b-2",
        ghost:
          "text-muted-foreground hover:text-foreground hover:bg-surface-muted rounded-xl",
        danger:
          "bg-danger text-white border-2 border-danger-lip border-b-4 hover:opacity-95 active:translate-y-[2px] active:border-b-2",
        link: "text-sky underline-offset-4 hover:underline px-0 h-auto font-bold",
      },
      size: {
        sm: "h-9 px-3.5 text-[13px] rounded-xl",
        md: "h-10 px-4.5",
        lg: "h-12 px-6 text-[15px]",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8 rounded-xl",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    if (asChild) {
      return (
        <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
          {children}
        </Comp>
      );
    }
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && <Loader2 className="animate-spin" aria-hidden />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };

import type * as React from "react";

import { nationalPart } from "@/lib/phone";
import { cn } from "@/lib/utils";

/** A phone field with a fixed "+91" prefix. Submits just the ten digits; the server adds +91. */
export function PhoneInput({
  defaultValue,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "defaultValue" | "type"> & { defaultValue?: string | null }) {
  return (
    <div
      className={cn(
        "flex h-10 w-full min-w-0 items-center rounded-md border bg-card shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        "has-[input[aria-invalid=true]]:border-destructive",
        className,
      )}
    >
      <span className="select-none border-r px-3 text-sm text-muted-foreground">+91</span>
      <input
        type="tel"
        inputMode="numeric"
        maxLength={14}
        placeholder="98765 43210"
        defaultValue={nationalPart(defaultValue)}
        className="h-full min-w-0 flex-1 rounded-r-md bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
        {...props}
      />
    </div>
  );
}

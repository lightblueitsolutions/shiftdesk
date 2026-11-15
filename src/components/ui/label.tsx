import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * A plain label rather than Radix's. Radix's Label exists mainly to stop a
 * click selecting adjacent text; that is not worth another dependency here,
 * and htmlFor already gives the association screen readers need.
 */
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm font-medium leading-none select-none",
        className,
      )}
      {...props}
    />
  );
}

export { Label };

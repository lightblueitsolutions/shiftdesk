"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type Props = Omit<React.ComponentProps<typeof Button>, "onClick"> & {
  /** Label shown after the first click, asking for the second. */
  confirmLabel: string;
};

/**
 * A submit button that needs two clicks: the first turns it into
 * "Click again to …" for a few seconds, the second submits. For a decision
 * that is awkward to undo, like rejecting or withdrawing leave (Demo audit
 * 2.20: these went through on one click).
 */
export function ConfirmFormButton({ confirmLabel, children, ...props }: Props) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <Button
      type="submit"
      {...props}
      onClick={(e) => {
        if (!armed) {
          e.preventDefault();
          setArmed(true);
        }
      }}
    >
      {armed ? confirmLabel : children}
    </Button>
  );
}

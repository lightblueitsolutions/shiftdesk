import { cn } from "@/lib/utils";

import { ScaledScreen } from "./scaled-screen";

/**
 * A product screen at laptop proportions (16:10), framed as a glossy card —
 * no browser chrome, no window buttons, just ShiftDesk.
 */
export function ProductScreen({ children, className, size = "lg" }: { children: React.ReactNode; className?: string; size?: "lg" | "md" }) {
  // The showcase rows use a narrower canvas so the screen reads at half the page width.
  const [w, h] = size === "lg" ? [1440, 900] : [1200, 750];
  return (
    <div className={cn("relative rounded-[22px] bg-gradient-to-b from-white to-[#eef3f9] p-2 shadow-[0_40px_90px_-30px_rgba(27,79,138,0.35),0_12px_30px_-12px_rgba(15,30,60,0.18)] ring-1 ring-[#dfe6ef]", className)}>
      <div className="overflow-hidden rounded-[16px] ring-1 ring-[var(--line)]">
        <ScaledScreen width={w} height={h}>
          {children}
        </ScaledScreen>
      </div>
    </div>
  );
}

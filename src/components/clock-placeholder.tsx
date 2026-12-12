/** Dashes laid over an invisible sample of the real text, so a clock keeps its width before its first tick. */
export function ClockPlaceholder({ size, text }: { size: string; text: string }) {
  return (
    <span className="inline-grid">
      <span aria-hidden className="invisible col-start-1 row-start-1">
        {size}
      </span>
      <span className="col-start-1 row-start-1 text-center">{text}</span>
    </span>
  );
}

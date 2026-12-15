/** The signature dot of the paid product (drifts slowly between teal, green and amber). */
export default function BrandDot({ className = "h-3 w-3" }: { className?: string }) {
  return <span aria-hidden className={`brand-dot ${className}`} />;
}

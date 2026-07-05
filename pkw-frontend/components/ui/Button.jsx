"use client";

const VARIANTS = {
  primary:
    "bg-brass text-ink hover:bg-brass-bright active:bg-brass-dim disabled:bg-brass/40",
  secondary:
    "bg-transparent text-bone border border-ink-line hover:border-brass/60 hover:text-brass-bright disabled:opacity-40",
  ghost:
    "bg-transparent text-bone/70 hover:text-bone hover:bg-white/5 disabled:opacity-40",
  danger:
    "bg-transparent text-rust border border-rust/50 hover:bg-rust/10 disabled:opacity-40",
};

const SIZES = {
  sm: "text-xs px-2.5 py-1.5 gap-1.5",
  md: "text-sm px-3.5 py-2 gap-2",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  as: Component = "button",
  ...props
}) {
  return (
    <Component
      className={`inline-flex items-center justify-center rounded-sm font-medium
        transition-colors duration-150 disabled:cursor-not-allowed
        ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}

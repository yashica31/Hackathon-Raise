export default function Textarea({ className = "", ...props }) {
  return (
    <textarea
      className={`w-full bg-ink border border-ink-line rounded-sm px-3 py-2.5 text-sm
        text-bone placeholder:text-bone/35 resize-none
        focus:border-brass/60 transition-colors ${className}`}
      {...props}
    />
  );
}

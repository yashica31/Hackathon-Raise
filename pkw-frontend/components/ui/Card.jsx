export default function Card({ children, className = "" }) {
  return (
    <div
      className={`bg-ink-soft border border-ink-line rounded-md shadow-card ${className}`}
    >
      {children}
    </div>
  );
}

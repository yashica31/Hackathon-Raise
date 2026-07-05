export function EmptyState({ title, body }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center px-8 py-16">
      <p className="font-display italic text-xl text-bone/70">{title}</p>
      {body && <p className="mt-2 text-sm text-bone/40 max-w-sm">{body}</p>}
    </div>
  );
}

export function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <div className="rounded-sm border border-rust/40 bg-rust/10 px-3 py-2 text-sm text-rust">
      {message}
    </div>
  );
}

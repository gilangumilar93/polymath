import { useState } from "react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [on, setOn] = useState(false);
  return (
    <button
      type="button"
      className="chip"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(
          () => {
            setOn(true);
            window.setTimeout(() => setOn(false), 1200);
          },
          () => setOn(false),
        );
      }}
    >
      {on ? "Copied" : label}
    </button>
  );
}

export function SectionTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="mb-3">
      <p className="text-xs tracking-widest text-fog uppercase">{kicker}</p>
      <h2 className="font-display text-3xl leading-none text-paper">{title}</h2>
    </div>
  );
}

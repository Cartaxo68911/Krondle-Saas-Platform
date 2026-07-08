"use client";

export function Toast(props: { message: { kind: "ok" | "err"; text: string } | null }) {
  const msg = props.message;
  if (!msg) return null;

  const isErr = msg.kind === "err";

  return (
    <div className={`krToast ${isErr ? "krToast--err" : "krToast--ok"}`} role="status" aria-live="polite">
      {msg.text}
      <style jsx>{`
        .krToast {
          position: fixed;
          top: 14px;
          right: 14px;
          z-index: 80;
          padding: 10px 12px;
          border-radius: 14px;
          color: var(--text);
          font-weight: 850;
          box-shadow: var(--shadow);
          backdrop-filter: blur(10px);
        }

        .krToast--ok {
          border: 1px solid color-mix(in srgb, #22c55e 35%, var(--border));
          background: color-mix(in srgb, #22c55e 12%, var(--panel2));
        }

        .krToast--err {
          border: 1px solid color-mix(in srgb, #ef4444 35%, var(--border));
          background: color-mix(in srgb, #ef4444 12%, var(--panel2));
        }
      `}</style>
    </div>
  );
}
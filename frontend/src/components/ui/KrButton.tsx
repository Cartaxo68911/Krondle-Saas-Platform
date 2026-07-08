"use client";

import React from "react";

type Variant = "default" | "primary" | "danger" | "ghost";
type Size = "sm" | "md";

export function KrButton(
  props: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: Variant;
    size?: Size;
    fullWidth?: boolean;
  }
) {
  const { variant = "default", size = "md", fullWidth = false, className, ...rest } = props;

  return (
    <>
      <button
        {...rest}
        data-variant={variant}
        data-size={size}
        data-fullwidth={fullWidth ? "true" : "false"}
        className={`krBtn ${className ?? ""}`}
      />
      <style jsx>{`
        .krBtn {
          appearance: none;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          border-radius: 12px;
          font-weight: 650;
          font-size: 15px;
          cursor: pointer;
          user-select: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          white-space: nowrap;
          transition: background 120ms ease, border-color 120ms ease, transform 120ms ease, opacity 120ms ease;
        }

        .krBtn[data-fullwidth="true"] {
          width: 100%;
        }

        /* sizes */
        .krBtn[data-size="sm"] {
          height: 34px;
          padding: 0 10px;
          border-radius: 12px;
        }
        .krBtn[data-size="md"] {
          height: 38px;
          padding: 0 12px;
          border-radius: 12px;
        }

        .krBtn:hover {
          background: color-mix(in srgb, var(--panel2) 70%, rgba(255, 255, 255, 0.08));
        }
        .krBtn:active {
          transform: translateY(1px);
        }
        .krBtn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
          transform: none;
        }

        /* variants */
        .krBtn[data-variant="default"] {
          background: var(--panel2);
          border-color: var(--border);
        }

        .krBtn[data-variant="ghost"] {
          background: transparent;
          border-color: var(--border);
        }
        .krBtn[data-variant="ghost"]:hover {
          background: color-mix(in srgb, var(--panel2) 65%, rgba(255, 255, 255, 0.06));
        }

        .krBtn[data-variant="primary"] {
          background: var(--brand-soft);
          border-color: color-mix(in srgb, var(--brand) 35%, var(--border));
        }
        .krBtn[data-variant="primary"]:hover {
          background: color-mix(in srgb, var(--brand-soft) 80%, rgba(255, 255, 255, 0.06));
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
        }

        .krBtn[data-variant="danger"] {
          border-color: color-mix(in srgb, #ef4444 35%, var(--border));
          background: color-mix(in srgb, #ef4444 14%, var(--panel2));
          color: color-mix(in srgb, #ef4444 20%, var(--text));
        }
        .krBtn[data-variant="danger"]:hover {
          background: color-mix(in srgb, #ef4444 18%, var(--panel2));
          border-color: color-mix(in srgb, #ef4444 45%, var(--border));
        }
      `}</style>
    </>
  );
}

"use client";

import React from "react";

export const KrInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }
>(function KrInput({ className, invalid, ...rest }, ref) {
  return (
    <>
      <input ref={ref} {...rest} data-invalid={invalid ? "true" : "false"} className={`krInput ${className ?? ""}`} />
      <style jsx>{`
        .krInput {
          width: 100%;
          max-width: 100%;
          box-sizing: border-box;
          display: block;

          height: 40px;
          border-radius: 14px;
          padding: 0 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          outline: none;
          font-size: 13px;
          font-weight: 600;
          transition: box-shadow 120ms ease, border-color 120ms ease, background 120ms ease, opacity 120ms ease;
       }

        .krInput::placeholder {
          color: var(--muted);
          font-weight: 600;
        }

        .krInput:hover {
          background: color-mix(in srgb, var(--panel2) 70%, rgba(255, 255, 255, 0.08));
        }

        .krInput:focus {
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 25%, transparent);
        }

        .krInput:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .krInput[data-invalid="true"] {
          border-color: color-mix(in srgb, #ef4444 35%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, #ef4444 18%, transparent);
        }
      `}</style>
    </>
  );
});

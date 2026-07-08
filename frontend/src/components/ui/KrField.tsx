"use client";

import React from "react";

export function KrField(props: {
  label?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`krField ${props.className ?? ""}`}>
      {props.label ? <div className="krField__label">{props.label}</div> : null}
      <div className="krField__control">{props.children}</div>
      {props.error ? (
        <div className="krField__error">{props.error}</div>
      ) : props.hint ? (
        <div className="krField__hint">{props.hint}</div>
      ) : null}

      <style jsx>{`
        .krField {
          width: 100%;
          min-width: 0;
        }

        .krField__label {
          font-size: 11px;
          font-weight: 600;
          color: var(--muted);
          margin-bottom: 6px;
        }

        .krField__control {
          min-width: 0;
        }

        .krField__hint {
          margin-top: 6px;
          font-size: 11px;
          color: var(--muted);
          font-weight: 600;
        }

        .krField__error {
          margin-top: 6px;
          font-size: 11px;
          font-weight: 700;
          color: color-mix(in srgb, #ef4444 22%, var(--text));
        }
      `}</style>
    </div>
  );
}

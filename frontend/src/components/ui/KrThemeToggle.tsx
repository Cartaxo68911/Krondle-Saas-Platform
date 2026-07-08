"use client";

import React from "react";

export function KrThemeToggle(props: {
  checked: boolean; // true = light
  onChange: () => void;
  disabled?: boolean;
}) {
  const { checked, onChange, disabled } = props;

  return (
    <button
      type="button"
      className={`krTg ${checked ? "isOn" : ""}`}
      onClick={onChange}
      disabled={disabled}
      role="switch"
      aria-checked={checked}
      aria-label="Alternar tema"
    >
      <span className="krTg__sw" aria-hidden>
        <span className="krTg__track" />
        <span className="krTg__knob" />
      </span>

      <span className="krTg__txt">{checked ? "Light" : "Dark"}</span>

      <style jsx>{`
        .krTg {
          display: inline-flex;
          align-items: center;
          gap: 10px;

          padding: 6px 10px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 60%, transparent);
          backdrop-filter: blur(10px);

          cursor: pointer;
          user-select: none;
          transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
        }

        .krTg:active {
          transform: translateY(1px);
        }
        .krTg:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        /* ✅ wrapper relativo só para o switch */
        .krTg__sw {
          position: relative;
          width: 56px;
          height: 30px;
          flex: 0 0 auto;
        }

        .krTg__track {
          position: absolute;
          inset: 0;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: var(--panel2);
          box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 6%, transparent);
        }

        .krTg__knob {
          position: absolute;
          top: 1px;
          left: 1px;
          width: 26px;
          height: 26px;
          border-radius: 999px;

          /* ✅ knob sempre legível em dark e light */
          background: color-mix(in srgb, var(--panel) 70%, var(--text) 8%);
          border: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
          box-shadow: 0 10px 18px rgba(0, 0, 0, 0.25);

          transform: translateX(0);
          transition: transform 160ms ease, background 140ms ease;
        }

        .krTg.isOn .krTg__knob {
          transform: translateX(26px);
          background: color-mix(in srgb, var(--brand) 18%, var(--panel));
        }

        .krTg__txt {
          font-size: 12px;
          font-weight: 850;
          color: var(--text);
          min-width: 42px;
          text-align: right;
        }
      `}</style>
    </button>
  );
}
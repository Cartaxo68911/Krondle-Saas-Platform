"use client";

import React from "react";

export function KrFab(props: {
  onClick: () => void;
  ariaLabel?: string;
  children?: React.ReactNode; // default "+"
}) {
  return (
    <>
      <button
        type="button"
        className="krFab"
        aria-label={props.ariaLabel ?? "Ação"}
        onClick={props.onClick}
      >
        {props.children ?? "+"}
      </button>

      <style jsx>{`
        .krFab{
          position: fixed;
          right: 16px;
          bottom: 16px;
          z-index: 70;

          width: 46px;
          height: 46px;
          border-radius: 16px;

          display: grid;
          place-items: center;

          border: 1px solid color-mix(in srgb, var(--brand) 40%, var(--border));
          background: color-mix(in srgb, var(--brand) 22%, var(--panel));
          color: var(--text);

          box-shadow:
            0 18px 55px rgba(0,0,0,.35),
            0 0 0 1px color-mix(in srgb, var(--brand) 16%, transparent) inset;

          backdrop-filter: blur(10px);
          font-size: 20px;
          font-weight: 900;
        }
        .krFab:active{ transform: translateY(1px); }
      `}</style>
    </>
  );
}

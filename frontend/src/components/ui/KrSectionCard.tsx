"use client";

import React from "react";

export function KrSectionCard(props: {
  title?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`krCard ${props.className ?? ""}`}>
      {(props.title || props.right) && (
        <header className="krCard__head" data-title={props.title ? "true" : "false"}>
          {props.title ? <div className="krCard__title">{props.title}</div> : <div />}
          <div className="krCard__right">{props.right}</div>
        </header>
      )}


      <div className="krCard__body">{props.children}</div>

      <style jsx>{`
        .krCard {
          border: 1px solid var(--border);
          background: var(--panel2);
          border-radius: 16px;
          overflow: visible;
        }

        .krCard__head {
          display: grid;
          grid-template-columns: 1fr auto;
          align-items: center;
          gap: 10px;
          padding: 10px 12px;
          border-bottom: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel2) 80%, rgba(255, 255, 255, 0.05));
        }


        .krCard__title {
          min-width: 0;
          font-size: 12px;
          font-weight: 750;
          color: var(--text);
          letter-spacing: -0.15px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .krCard__right {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
        }

        .krCard__body {
          padding: 12px;
        }
      `}</style>
    </section>
  );
}

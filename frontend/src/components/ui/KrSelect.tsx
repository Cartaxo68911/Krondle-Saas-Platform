"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type KrSelectOption = {
  value: string;
  label: string;
  right?: string; // ex: "30m"
  disabled?: boolean;
};

export function KrSelect(props: {
  label?: string;
  value: string;
  options: KrSelectOption[];
  placeholder?: string;
  disabled?: boolean;

  searchable?: boolean;
  searchPlaceholder?: string;

  /** ✅ Se false, NÃO faz portal para document.body (útil dentro de modais) */
  portal?: boolean;

  onChange: (value: string) => void;
}) {
  const {
    label,
    value,
    options,
    placeholder = "Selecionar…",
    disabled,
    searchable = false,
    searchPlaceholder = "Pesquisar…",
    portal = true,
    onChange,
  } = props;

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  useEffect(() => setMounted(true), []);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!searchable || !qq) return options;
    return options.filter((o) => o.label.toLowerCase().includes(qq));
  }, [options, q, searchable]);

  // Close on ESC
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Click outside (desktop) — só quando está em portal (senão pode fechar “à toa” dentro de modais)
  useEffect(() => {
    if (!open || isMobile) return;
    if (!portal) return;

    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, isMobile, portal]);

  // Reset search when opening/closing
  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  // Lock scroll on mobile overlay (só quando portal true — em modal já tens lock normalmente)
  useEffect(() => {
    if (!open || !isMobile) return;
    if (!portal) return;

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, isMobile, portal]);

  function commit(v: string) {
    onChange(v);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    if (portal) return;

    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, portal]);

  const [pop, setPop] = useState({ top: 0, left: 12, width: 320 });

  useEffect(() => {
    if (!open || !mounted || isMobile || !portal) return;

    const calc = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;

      const vw = window.innerWidth;
      const width = Math.min(360, Math.max(260, r.width ?? 320));
      const left = Math.max(12, Math.min(r.left ?? 12, vw - 12 - width));
      const top = (r.bottom ?? 0) + 8;

      setPop({ top, left, width });
    };

    calc();
    window.addEventListener("resize", calc);
    window.addEventListener("scroll", calc, true);
    return () => {
      window.removeEventListener("resize", calc);
      window.removeEventListener("scroll", calc, true);
    };
  }, [open, mounted, isMobile, portal]);

  const overlay = !portal ? (
    // ===== INLINE (sem portal): popover preso ao botão =====
    <div className="krS__inlineWrap" ref={panelRef}>
      {searchable ? (
        <div className="krS__searchRow">
          <input
            className="krS__search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            autoFocus
          />
        </div>
      ) : null}

      <div className="krS__list" role="listbox" aria-label={label ?? "select"}>
        {filtered.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              className={`krS__opt ${active ? "krS__opt--active" : ""}`}
              onClick={() => !o.disabled && commit(o.value)}
              disabled={!!o.disabled}
              role="option"
              aria-selected={active}
            >
              <span className="krS__optL">{o.label}</span>
              {o.right ? <span className="krS__optR">{o.right}</span> : null}
            </button>
          );
        })}
        {!filtered.length ? <div className="krS__empty">Sem resultados</div> : null}
      </div>
    </div>
  ) : isMobile ? (
    // ===== PORTAL + MOBILE =====
    <div className="krS__overlay">
      <div className="krS__backdrop" onClick={() => setOpen(false)} />
      <div className="krS__sheet" ref={panelRef}>
        <div className="krS__sheetHandle" />
        {searchable ? (
          <div className="krS__searchRow">
            <input
              className="krS__search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
            />
          </div>
        ) : null}
        <div className="krS__list" role="listbox" aria-label={label ?? "select"}>
          {filtered.map((o) => {
            const active = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                className={`krS__opt ${active ? "krS__opt--active" : ""}`}
                onClick={() => !o.disabled && commit(o.value)}
                disabled={!!o.disabled}
                role="option"
                aria-selected={active}
              >
                <span className="krS__optL">{o.label}</span>
                {o.right ? <span className="krS__optR">{o.right}</span> : null}
              </button>
            );
          })}
          {!filtered.length ? <div className="krS__empty">Sem resultados</div> : null}
        </div>
      </div>
    </div>
  ) : (
    // ===== PORTAL + DESKTOP =====
    <div className="krS__overlay">
      <div className="krS__backdrop krS__backdrop--transparent" onClick={() => setOpen(false)} />
      <div
        className="krS__popover"
        ref={panelRef}
        style={{ top: pop.top || 0, left: pop.left, width: pop.width, opacity: pop.top ? 1 : 0 }}
      >
        {searchable ? (
          <div className="krS__searchRow">
            <input
              className="krS__search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
            />
          </div>
        ) : null}

        <div className="krS__list" role="listbox" aria-label={label ?? "select"}>
          {filtered.map((o) => {
            const active = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                className={`krS__opt ${active ? "krS__opt--active" : ""}`}
                onClick={() => !o.disabled && commit(o.value)}
                disabled={!!o.disabled}
                role="option"
                aria-selected={active}
              >
                <span className="krS__optL">{o.label}</span>
                {o.right ? <span className="krS__optR">{o.right}</span> : null}
              </button>
            );
          })}
          {!filtered.length ? <div className="krS__empty">Sem resultados</div> : null}
        </div>
      </div>
    </div>
  );

  const dropdown = mounted && open ? (portal ? createPortal(overlay, document.body) : overlay) : null;

  return (
    <div className="krS">
      {label ? <div className="krS__label">{label}</div> : null}

      <button
        ref={btnRef}
        type="button"
        className="krS__btn"
        disabled={!!disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`krS__btnText ${selected ? "" : "krS__btnText--placeholder"}`}>
          {selected?.label ?? placeholder}
        </span>
        <span className="krS__chev">▾</span>
      </button>

      {dropdown}

      <style jsx global>{`
        .krS{ width:100%; position: relative; }

        .krS__label{
          font-size: 11px;
          color: var(--muted);
          margin-bottom: 6px;
          font-weight: 600;
        }

        .krS__inlineWrap{
          position: absolute;
          left: 0;
          right: 0;
          top: calc(100% + 8px);
          border-radius: 14px;
          border: 1px solid var(--border);
          background: var(--panel);
          box-shadow: var(--shadow);
          overflow: hidden;
          z-index: 9999;
        }

        .krS__inlineWrap .krS__list{
          max-height: 260px;
        }

        .krS__btn{
          width:100%;
          height: 38px;
          border-radius: 12px;
          padding: 0 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          outline: none;
          cursor:pointer;
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap: 10px;
        }
        .krS__btn:disabled{ opacity:.6; cursor:not-allowed; }
        .krS__btn:hover{ background: color-mix(in srgb, var(--panel2) 72%, rgba(255,255,255,.06)); }
        .krS__btn:focus{
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent);
        }

        .krS__btnText{
          font-size: 12px;
          font-weight: 650;
          letter-spacing: -0.1px;
          overflow:hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .krS__btnText--placeholder{ color: var(--muted); font-weight: 600; }
        .krS__chev{ color: var(--muted); font-size: 12px; }

        .krS__overlay{ position: fixed; inset: 0; z-index: 2147483647; }
        .krS__backdrop{
          position:absolute; inset:0;
          background: rgba(0,0,0,.45);
          backdrop-filter: blur(6px);
        }
        .krS__backdrop--transparent{
          background: transparent;
          backdrop-filter: none;
        }

        .krS__popover{
          position:absolute;
          border-radius: 14px;
          border: 1px solid var(--border);
          background: var(--panel);
          box-shadow: var(--shadow);
          overflow: hidden;
        }

        .krS__sheet{
          position:absolute;
          left:0; right:0; bottom:0;
          border-top-left-radius: 18px;
          border-top-right-radius: 18px;
          border-top: 1px solid var(--border);
          background: var(--panel);
          box-shadow: var(--shadow);
          max-height: 70vh;
          overflow:hidden;
        }
        .krS__sheetHandle{
          width: 44px; height: 5px;
          background: var(--border);
          border-radius: 999px;
          margin: 10px auto 6px;
        }

        .krS__searchRow{
          padding: 10px 12px;
          border-bottom: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 88%, var(--panel2));
        }
        .krS__search{
          width:100%;
          height: 38px;
          border-radius: 12px;
          padding: 0 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          outline:none;
          font-size: 12px;
          font-weight: 600;
        }
        .krS__search:focus{
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent);
        }

        .krS__list{
          max-height: 320px;
          overflow:auto;
          padding: 6px;
        }

       .krS__opt{
          width: 100%;
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap: 10px;
          padding: 10px 10px;
          border-radius: 12px;
          border: 1px solid transparent;
          background: transparent;
          color: var(--text);
          cursor: pointer;
          text-align:left;
          transition:
            background 120ms ease,
            border-color 120ms ease,
            box-shadow 120ms ease;
        }

        .krS__opt:hover:not(:disabled){
          background: color-mix(in srgb, var(--panel2) 66%, rgba(255,255,255,.10));
          border-color: color-mix(in srgb, var(--border) 88%, rgba(255,255,255,.10));
        }

        .krS__opt:disabled{
          opacity:.55;
          cursor:not-allowed;
        }

        .krS__opt--active{
          background: color-mix(in srgb, var(--brand) 16%, var(--panel2));
          border-color: color-mix(in srgb, var(--brand) 34%, var(--border));
          box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--brand) 14%, transparent);
        }

        .krS__opt--active:hover:not(:disabled){
          background: color-mix(in srgb, var(--brand) 22%, var(--panel2));
          border-color: color-mix(in srgb, var(--brand) 40%, var(--border));
        }

        .krS__optL{
          font-size: 12px;
          font-weight: 650;
          overflow:hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .krS__optR{
          font-size: 12px;
          font-weight: 700;
          color: var(--muted);
          white-space: nowrap;
        }

        .krS__empty{
          padding: 12px 10px;
          color: var(--muted);
          font-size: 12px;
          font-weight: 600;
        }
      `}</style>
    </div>
  );
}
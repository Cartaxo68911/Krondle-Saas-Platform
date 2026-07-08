"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type KrMultiSelectOption = {
  value: string;
  label: string;
  right?: string;
  disabled?: boolean;
};

export function KrMultiSelect(props: {
  label?: string;
  values: string[];
  options: KrMultiSelectOption[];
  placeholder?: string;
  disabled?: boolean;

  searchable?: boolean;
  searchPlaceholder?: string;
  portal?: boolean;

  onChange: (values: string[]) => void;
}) {
  const {
    label,
    values,
    options,
    placeholder = "Selecionar…",
    disabled,
    searchable = true,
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
  const [pop, setPop] = useState({ top: 0, left: 12, width: 320 });

  useEffect(() => {
    const mql = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  useEffect(() => setMounted(true), []);

  const selectedSet = useMemo(() => new Set(values), [values]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!searchable || !qq) return options;
    return options.filter((o) => o.label.toLowerCase().includes(qq));
  }, [options, q, searchable]);

  const selectedLabels = useMemo(() => {
    return options.filter((o) => selectedSet.has(o.value)).map((o) => o.label);
  }, [options, selectedSet]);

  const buttonText = useMemo(() => {
    if (!selectedLabels.length) return placeholder;
    if (selectedLabels.length <= 2) return selectedLabels.join(", ");
    return `${selectedLabels.length} serviços selecionados`;
  }, [selectedLabels, placeholder]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open || isMobile) return;

    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, isMobile]);

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  useEffect(() => {
    if (!open || !isMobile) return;
    if (!portal) return;

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, isMobile, portal]);

  useEffect(() => {
    if (!open || !mounted || isMobile || !portal) return;

    const calc = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const width = r.width ?? 320;
      const left = r.left ?? 12;

      const estimatedHeight = searchable ? 270 : 220;
      const spaceBelow = vh - r.bottom;
      const spaceAbove = r.top;

      let top = r.bottom + 8;

      if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
        top = Math.max(12, r.top - estimatedHeight - 8);
      } else {
        top = Math.min(vh - estimatedHeight - 12, r.bottom + 8);
      }

      setPop({ top, left, width });
    };

    calc();
    window.addEventListener("resize", calc);
    window.addEventListener("scroll", calc, true);
    return () => {
      window.removeEventListener("resize", calc);
      window.removeEventListener("scroll", calc, true);
    };
  }, [open, mounted, isMobile, portal, searchable]);

  function toggleValue(v: string) {
    const next = selectedSet.has(v)
      ? values.filter((x) => x !== v)
      : [...values, v];
    onChange(next);
  }

  function clearAll() {
    onChange([]);
  }

  function renderOption(o: KrMultiSelectOption) {
    const active = selectedSet.has(o.value);

    return (
      <button
        key={o.value}
        type="button"
        className={`krMS__opt ${active ? "krMS__opt--active" : ""}`}
        onClick={() => !o.disabled && toggleValue(o.value)}
        disabled={!!o.disabled}
        role="option"
        aria-selected={active}
      >
        <span className={`krMS__radio ${active ? "isOn" : ""}`} aria-hidden="true" />

        <div className="krMS__optBody">
          <div className="krMS__optTitle">{o.label}</div>
          {o.right ? <div className="krMS__optMeta">{o.right}</div> : null}
        </div>
      </button>
    );
  }

  const overlay = !portal ? (
    <div className="krMS__inlineWrap" ref={panelRef}>
      {searchable ? (
        <div className="krMS__searchRow">
          <input
            className="krMS__search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            autoFocus
          />
        </div>
      ) : null}

      <div className="krMS__list" role="listbox" aria-label={label ?? "multi select"}>
        {filtered.map(renderOption)}
        {!filtered.length ? <div className="krMS__empty">Sem resultados</div> : null}
      </div>

      <div className="krMS__footer">
        <button type="button" className="krMS__footBtn" onClick={clearAll}>
          Limpar
        </button>
        <button
          type="button"
          className="krMS__footBtn krMS__footBtn--primary"
          onClick={() => setOpen(false)}
        >
          Fechar
        </button>
      </div>
    </div>
  ) : isMobile ? (
    <div className="krMS__overlay">
      <div className="krMS__backdrop" onClick={() => setOpen(false)} />
      <div className="krMS__sheet" ref={panelRef}>
        <div className="krMS__sheetHandle" />

        {searchable ? (
          <div className="krMS__searchRow">
            <input
              className="krMS__search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
            />
          </div>
        ) : null}

        <div className="krMS__list" role="listbox" aria-label={label ?? "multi select"}>
          {filtered.map(renderOption)}
          {!filtered.length ? <div className="krMS__empty">Sem resultados</div> : null}
        </div>

        <div className="krMS__footer">
          <button type="button" className="krMS__footBtn" onClick={clearAll}>
            Limpar
          </button>
          <button
            type="button"
            className="krMS__footBtn krMS__footBtn--primary"
            onClick={() => setOpen(false)}
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  ) : (
    <div className="krMS__overlay">
      <div
        className="krMS__backdrop krMS__backdrop--transparent"
        onClick={() => setOpen(false)}
      />
      <div
        className="krMS__popover"
        ref={panelRef}
        style={{
          top: pop.top || 0,
          left: pop.left,
          width: pop.width,
          opacity: pop.top ? 1 : 0,
        }}
      >
        {searchable ? (
          <div className="krMS__searchRow">
            <input
              className="krMS__search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
            />
          </div>
        ) : null}

        <div className="krMS__list" role="listbox" aria-label={label ?? "multi select"}>
          {filtered.map(renderOption)}
          {!filtered.length ? <div className="krMS__empty">Sem resultados</div> : null}
        </div>

        <div className="krMS__footer">
          <button type="button" className="krMS__footBtn" onClick={clearAll}>
            Limpar
          </button>
          <button
            type="button"
            className="krMS__footBtn krMS__footBtn--primary"
            onClick={() => setOpen(false)}
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );

  const dropdown = mounted && open ? (portal ? createPortal(overlay, document.body) : overlay) : null;

  return (
    <div className="krMS">
      {label ? <div className="krMS__label">{label}</div> : null}

      <button
        ref={btnRef}
        type="button"
        className="krMS__btn"
        disabled={!!disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`krMS__btnText ${values.length ? "" : "krMS__btnText--placeholder"}`}>
          {buttonText}
        </span>
        <span className="krMS__chev">▾</span>
      </button>

      {dropdown}

      <style jsx global>{`
        .krMS {
          width: 100%;
          position: relative;
        }

        .krMS__label {
          font-size: 11px;
          color: var(--muted);
          margin-bottom: 6px;
          font-weight: 600;
        }

        .krMS__btn {
          width: 100%;
          height: 38px;
          border-radius: 12px;
          padding: 0 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          outline: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .krMS__btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .krMS__btn:hover {
          background: color-mix(in srgb, var(--panel2) 72%, rgba(255,255,255,.06));
        }

        .krMS__btn:focus {
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent);
        }

        .krMS__btnText {
          font-size: 12px;
          font-weight: 650;
          letter-spacing: -0.1px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          text-align: left;
        }

        .krMS__btnText--placeholder {
          color: var(--muted);
          font-weight: 600;
        }

        .krMS__chev {
          color: var(--muted);
          font-size: 12px;
          flex: 0 0 auto;
        }

        .krMS__inlineWrap {
          position: absolute;
          left: 0;
          right: 0;
          top: calc(100% + 8px);
          border-radius: 14px;
          border: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 94%, black 6%);
          backdrop-filter: blur(10px);
          box-shadow: var(--shadow);
          overflow: hidden;
          z-index: 9999;
        }

        .krMS__overlay {
          position: fixed;
          inset: 0;
          z-index: 2147483647;
        }

        .krMS__backdrop {
          position: absolute;
          inset: 0;
          background: rgba(0,0,0,.45);
          backdrop-filter: blur(6px);
        }

        .krMS__backdrop--transparent {
          background: transparent;
          backdrop-filter: none;
        }

        .krMS__popover {
          position: absolute;
          border-radius: 14px;
          border: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 94%, black 6%);
          backdrop-filter: blur(10px);
          box-shadow: var(--shadow);
          overflow: hidden;
          max-height: min(320px, calc(100vh - 24px));
        }

        .krMS__sheet {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          border-top-left-radius: 18px;
          border-top-right-radius: 18px;
          border-top: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 94%, black 6%);
          backdrop-filter: blur(10px);
          box-shadow: var(--shadow);
          max-height: 70vh;
          overflow: hidden;
        }

        .krMS__sheetHandle {
          width: 44px;
          height: 5px;
          background: var(--border);
          border-radius: 999px;
          margin: 10px auto 6px;
        }

        .krMS__searchRow {
          padding: 10px 12px;
          border-bottom: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 88%, var(--panel2));
        }

        .krMS__search {
          width: 100%;
          height: 38px;
          border-radius: 12px;
          padding: 0 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          outline: none;
          font-size: 12px;
          font-weight: 600;
        }

        .krMS__search:focus {
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent);
        }

        .krMS__list {
          max-height: 168px;
          overflow: auto;
          padding: 6px;
          scrollbar-width: thin;
          scrollbar-color: color-mix(in srgb, var(--border) 85%, var(--panel2)) var(--panel);
        }

        .krMS__list::-webkit-scrollbar {
            width: 10px;
        }

        .krMS__list::-webkit-scrollbar-track {
            background: var(--panel);
            border-radius: 999px;
        }

        .krMS__list::-webkit-scrollbar-thumb {
            background: color-mix(in srgb, var(--border) 85%, var(--panel2));
            border-radius: 999px;
            border: 2px solid var(--panel);
        }

        .krMS__list::-webkit-scrollbar-thumb:hover {
            background: color-mix(in srgb, var(--muted) 55%, var(--panel2));
        }

        .krMS__opt {
          width: 100%;
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 10px 10px;
          border-radius: 12px;
          border: 1px solid transparent;
          background: transparent;
          color: var(--text);
          cursor: pointer;
          text-align: left;
        }

        .krMS__opt:hover {
          background: color-mix(in srgb, var(--panel2) 75%, rgba(255,255,255,.06));
        }

        .krMS__opt:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .krMS__opt--active {
          background: color-mix(in srgb, var(--brand) 10%, var(--panel2));
          border-color: color-mix(in srgb, var(--brand) 30%, var(--border));
        }

        .krMS__radio {
          width: 16px;
          height: 16px;
          margin-top: 2px;
          border-radius: 999px;
          border: 2px solid var(--muted);
          background: transparent;
          flex: 0 0 auto;
          transition: background 120ms ease, border-color 120ms ease, transform 120ms ease;
        }

        .krMS__radio.isOn {
          background: color-mix(in srgb, var(--text) 88%, black 12%);
          border-color: color-mix(in srgb, var(--text) 88%, black 12%);
        }

        .krMS__optBody {
          min-width: 0;
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .krMS__optTitle {
            min-width: 0;
            flex: 1;
            font-size: 13px;
            font-weight: 800;
            line-height: 1.15;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .krMS__optMeta {
          flex: 0 0 auto;
          font-size: 12px;
          font-weight: 700;
          color: var(--muted);
          line-height: 1.15;
          text-align: right;
          white-space: nowrap;
        }

        .krMS__empty {
          padding: 12px 10px;
          color: var(--muted);
          font-size: 12px;
          font-weight: 600;
        }

        .krMS__footer {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
          padding: 10px 12px 12px;
          border-top: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 88%, var(--panel2));
        }

        .krMS__footBtn {
          height: 34px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .krMS__footBtn:hover {
          background: color-mix(in srgb, var(--panel2) 75%, rgba(255,255,255,.06));
        }

        .krMS__footBtn--primary {
          border-color: color-mix(in srgb, var(--brand) 40%, var(--border));
          background: color-mix(in srgb, var(--brand) 18%, var(--panel2));
        }
      `}</style>
    </div>
  );
}
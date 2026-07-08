"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./KrTimeField.module.css";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  step?: number;
  minTime?: string;
  maxTime?: string;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function splitTime(value: string) {
  const [hh = "09", mm = "00"] = (value || "").split(":");
  return { hh, mm };
}

function toMinutes(v: string) {
  const [h = "0", m = "0"] = (v || "00:00").split(":");
  return Number(h) * 60 + Number(m);
}

function normalizeStep(step?: number) {
  if (!step || Number.isNaN(step)) return 1;
  return Math.max(1, Math.min(60, Math.floor(step)));
}

function buildAllTimes(step: number) {
  const out: string[] = [];

  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += step) {
      out.push(`${pad(h)}:${pad(m)}`);
    }
  }

  return out;
}

export function KrTimeField({
  value,
  onChange,
  disabled = false,
  step = 1,
  minTime,
  maxTime,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const nativeRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const selectedHourRef = useRef<HTMLButtonElement | null>(null);
  const selectedMinuteRef = useRef<HTMLButtonElement | null>(null);

  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [popoverReady, setPopoverReady] = useState(false);
  const [popoverSide, setPopoverSide] = useState<"left" | "right">("left");
  const [popoverVertical, setPopoverVertical] = useState<"bottom" | "top">("bottom");

  const stepMinutes = useMemo(() => normalizeStep(step), [step]);
  const { hh, mm } = useMemo(() => splitTime(value), [value]);

  const allowedTimes = useMemo(() => {
    const all = buildAllTimes(stepMinutes);
    if (!minTime && !maxTime) return all;

    const min = minTime ? toMinutes(minTime) : 0;
    const max = maxTime ? toMinutes(maxTime) : 24 * 60 - 1;

    return all.filter((t) => {
      const v = toMinutes(t);
      return v >= min && v <= max;
    });
  }, [stepMinutes, minTime, maxTime]);

  const hours = useMemo(() => {
    const set = new Set<string>();
    for (const t of allowedTimes) set.add(t.slice(0, 2));
    return Array.from(set);
  }, [allowedTimes]);

  const minutes = useMemo(() => {
    const set = new Set<string>();
    for (const t of allowedTimes) {
      if (t.slice(0, 2) === hh) set.add(t.slice(3, 5));
    }

    const arr = Array.from(set);
    return arr.length ? arr : ["00"];
  }, [allowedTimes, hh]);

  useEffect(() => {
    const mql = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!open || isMobile) return;

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!rootRef.current?.contains(target)) setOpen(false);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, isMobile]);

  useEffect(() => {
    if (!open || isMobile) return;

    selectedHourRef.current?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });

    selectedMinuteRef.current?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  }, [open, isMobile, hh, mm]);

  useEffect(() => {
    if (!open || isMobile) {
      setPopoverReady(false);
      return;
    }

    const calcPlacement = () => {
      const rootRect = rootRef.current?.getBoundingClientRect();
      const popRect = popoverRef.current?.getBoundingClientRect();
      if (!rootRect || !popRect) return;

      const margin = 12;

      const nextSide =
        rootRect.left + popRect.width > window.innerWidth - margin &&
        rootRect.right - popRect.width >= margin
          ? "right"
          : "left";

      const nextVertical =
        rootRect.bottom + 8 + popRect.height > window.innerHeight - margin &&
        rootRect.top - 8 - popRect.height >= margin
          ? "top"
          : "bottom";

      setPopoverSide(nextSide);
      setPopoverVertical(nextVertical);
      setPopoverReady(true);
    };

    const raf = window.requestAnimationFrame(calcPlacement);
    window.addEventListener("resize", calcPlacement);
    window.addEventListener("scroll", calcPlacement, true);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", calcPlacement);
      window.removeEventListener("scroll", calcPlacement, true);
    };
  }, [open, isMobile, hh, mm]);

  function setHour(nextHour: string) {
    const firstMinuteForHour =
      allowedTimes.find((t) => t.startsWith(`${nextHour}:`))?.slice(3, 5) ?? "00";

    const nextMinutes = allowedTimes
      .filter((t) => t.startsWith(`${nextHour}:`))
      .map((t) => t.slice(3, 5));

    const nextMinute = nextMinutes.includes(mm) ? mm : firstMinuteForHour;
    onChange(`${nextHour}:${nextMinute}`);
  }

  function setMinute(nextMinute: string) {
    onChange(`${hh}:${nextMinute}`);
    setOpen(false);
  }

  function openField() {
    if (disabled) return;

    if (isMobile) {
      const el = nativeRef.current;
      if (!el) return;

      el.focus();

      try {
        if (typeof (el as HTMLInputElement & { showPicker?: () => void }).showPicker === "function") {
          (el as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
        } else {
          el.click();
        }
      } catch {
        el.click();
      }

      return;
    }

    setOpen((v) => !v);
  }

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type="button"
        className={styles.field}
        onClick={openField}
        disabled={disabled}
        aria-haspopup={isMobile ? undefined : "dialog"}
        aria-expanded={!isMobile ? open : undefined}
      >
        <span className={styles.value}>{value || "--:--"}</span>
      </button>

      {isMobile && (
        <input
          ref={nativeRef}
          className={styles.native}
          type="time"
          step={stepMinutes * 60}
          min={minTime}
          max={maxTime}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
        />
      )}

      {!isMobile && open && (
        <div
          ref={popoverRef}
          className={`${styles.popover} ${
            popoverSide === "right" ? styles.popoverRight : ""
          } ${popoverVertical === "top" ? styles.popoverTop : ""}`}
          style={{ opacity: popoverReady ? 1 : 0 }}
          role="dialog"
          aria-label="Selecionar hora"
        >
          <div className={styles.col}>
            <div className={styles.colTitle}>Hora</div>

            <div className={styles.list}>
              {hours.map((hour) => (
                <button
                  key={hour}
                  ref={hour === hh ? selectedHourRef : null}
                  type="button"
                  className={`${styles.option} ${hour === hh ? styles.optionActive : ""}`}
                  onClick={() => setHour(hour)}
                >
                  {hour}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.col}>
            <div className={styles.colTitle}>Min</div>

            <div className={styles.list}>
              {minutes.map((minute) => (
                <button
                  key={minute}
                  ref={minute === mm ? selectedMinuteRef : null}
                  type="button"
                  className={`${styles.option} ${minute === mm ? styles.optionActive : ""}`}
                  onClick={() => setMinute(minute)}
                >
                  {minute}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
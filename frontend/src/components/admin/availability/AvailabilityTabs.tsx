"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import styles from "./Availability.module.css";

export type AvailabilityTab = "hours" | "exceptions";

declare global {
  interface Window {
    __krondleAvailabilityDirty?: boolean;
  }
}

export function AvailabilityTabs(props: { value: AvailabilityTab }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setTab(tab: AvailabilityTab) {
    if (tab === props.value) return;

    if (typeof window !== "undefined" && window.__krondleAvailabilityDirty) {
      const shouldContinue = window.confirm(
        "Tem alterações por guardar nesta página. Se continuar, essas alterações podem ser perdidas. Pretende continuar?"
      );

      if (!shouldContinue) return;
    }

    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className={styles.tabsWrap}>
      <div className={styles.tabs} role="tablist" aria-label="Secções de disponibilidade">
        <button
          type="button"
          role="tab"
          aria-selected={props.value === "hours"}
          className={`${styles.tab} ${props.value === "hours" ? styles.tabActive : ""}`}
          onClick={() => setTab("hours")}
        >
          Horários
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={props.value === "exceptions"}
          className={`${styles.tab} ${props.value === "exceptions" ? styles.tabActive : ""}`}
          onClick={() => setTab("exceptions")}
        >
          Exceções
        </button>
      </div>
    </div>
  );
}
"use client";

import { useSearchParams } from "next/navigation";
import WorkingHoursPanel from "@/components/admin/working-hours/WorkingHoursPanel";
import ExceptionsPanel from "@/components/admin/exceptions/ExceptionsPanel";
import { AvailabilityTabs, type AvailabilityTab } from "./AvailabilityTabs";
import styles from "./Availability.module.css";

function getActiveTab(value: string | null): AvailabilityTab {
  return value === "exceptions" ? "exceptions" : "hours";
}

export default function AvailabilityPage() {
  const searchParams = useSearchParams();
  const activeTab = getActiveTab(searchParams.get("tab"));

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <div className={styles.copy}>
          <h1 className={styles.title}>Disponibilidade</h1>
        </div>

        <AvailabilityTabs value={activeTab} />
      </div>

      <div className={styles.panel}>
        {activeTab === "hours" ? (
          <WorkingHoursPanel hideHeader />
        ) : (
          <ExceptionsPanel hideHeader />
        )}
      </div>
    </div>
  );
}
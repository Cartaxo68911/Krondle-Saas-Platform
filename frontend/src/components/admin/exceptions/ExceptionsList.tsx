"use client";

import type { AdminExceptionDTO } from "@/lib/api/endpoints/admin/exception";
import { KrButton } from "@/components/ui/KrButton";
import { fmtExceptionRangePt, typeLabelPt } from "./exceptions.utils";
import styles from "./Exceptions.module.css";

export function ExceptionsList(props: {
  loading: boolean;
  items: AdminExceptionDTO[];
  onEdit: (it: AdminExceptionDTO) => void;
  onDelete: (it: AdminExceptionDTO) => void;
}) {
  if (props.loading) {
    return <div className={styles.listState}>A carregar exceções…</div>;
  }

  if (!props.items.length) {
    return <div className={styles.listState}>Sem exceções registadas.</div>;
  }

  return (
    <div className={styles.list}>
      {props.items.map((it) => {
        const isOffLike =
          it.type === "vacation" ||
          it.type === "medical_leave" ||
          it.type === "time_off";

        return (
          <div key={it.id} className={styles.row}>
            <div className={styles.rowLeft}>
              <div className={styles.rowTop}>
                <div className={styles.range}>{fmtExceptionRangePt(it)}</div>

                <span className={`${styles.tag} ${isOffLike ? styles.tagOff : styles.tagBlock}`}>
                  {typeLabelPt(it.type)}
                </span>
              </div>

              <div className={styles.reason}>
                {it.reason?.trim() ? it.reason : <span className={styles.muted}>Sem nota</span>}
              </div>
            </div>

            <div className={styles.actions}>
              <KrButton size="sm" variant="ghost" onClick={() => props.onEdit(it)}>
                Editar
              </KrButton>

              <KrButton size="sm" variant="ghost" onClick={() => props.onDelete(it)}>
                Remover
              </KrButton>
            </div>
          </div>
        );
      })}
    </div>
  );
}
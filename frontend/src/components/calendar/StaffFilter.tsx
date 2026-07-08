"use client";

import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { useEffect, useState } from "react";

export function StaffFilter(props: {
  staff: { id: string; name: string }[];
  value: string; // "" = todos
  onChange: (staffId: string) => void;
}) {
  const options: KrSelectOption[] = [
    { value: "", label: "Todos os barbeiros" },
    ...props.staff.map((s) => ({ value: s.id, label: s.name })),
  ];

  const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
      const mql = window.matchMedia("(max-width: 768px)");
      const update = () => setIsMobile(mql.matches);
      update();
      mql.addEventListener("change", update);
      return () => mql.removeEventListener("change", update);
    }, []);

    return (
    <div className="krStaffFilter">
      <KrSelect
        label="Barbeiro"
        value={props.value}
        options={options}
        onChange={props.onChange}
        searchable={!isMobile}
        searchPlaceholder="Procurar barbeiro…"
        portal={false}
      />

      <style jsx>{`
        .krStaffFilter {
          width: 100%;
          display: grid;
          gap: 10px;
        }

        /* dá “respiro” extra quando está dentro do BottomSheet */
        @media (max-width: 768px) {
          .krStaffFilter {
            gap: 12px;
          }
        }
      `}</style>
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";

const FullCalendar = dynamic(() => import("@fullcalendar/react"), { ssr: false });

export default FullCalendar;

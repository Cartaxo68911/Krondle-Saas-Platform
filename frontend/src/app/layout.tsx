import "./globals.css";
import "@/styles/admin-shell.css";

import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt" className={inter.variable}>
      <body>
        <ThemeProvider>
          <div className="kr-app">{children}</div>
        </ThemeProvider>
      </body>
    </html>
  );
}
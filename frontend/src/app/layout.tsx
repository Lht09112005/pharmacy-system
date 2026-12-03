import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { NotificationViewport } from "@/lib/notify";

export const metadata: Metadata = {
  title: "Nhà thuốc Minh Đức — TP. Hồ Chí Minh",
  description:
    "Hệ thống Quản lý & Bán lẻ Dược phẩm Nhà thuốc Minh Đức tại TP. Hồ Chí Minh",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
        />
      </head>
      <body
        suppressHydrationWarning
        className="bg-canvas text-body font-sans antialiased"
      >
        <AppShell>{children}</AppShell>
        <NotificationViewport />
      </body>
    </html>
  );
}

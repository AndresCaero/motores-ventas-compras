import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Motores · Ventas y compras",
    template: "%s · Motores",
  },
  description: "Compras y ventas de motores y repuestos con el tipo de cambio de cada operación, en bolivianos y dólares.",
};

export const viewport: Viewport = {
  themeColor: "#1d232b",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-BO" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}

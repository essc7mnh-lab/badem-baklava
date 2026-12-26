import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "لوحة التحكم",
  manifest: "/admin-manifest.json",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <>{children}</>;
}

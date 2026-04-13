import './globals.css';
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "途星剪辑台",
  description: "林哥专属数字家庭与影子导演中心",
  manifest: "/manifest.json",
  themeColor: "#050506",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="dark">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
      </head>
      <body className="antialiased min-h-screen bg-[#050506] overscroll-none touch-none">
        {children}
      </body>
    </html>
  );
}

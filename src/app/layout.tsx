import type { Metadata } from "next";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import { AuthSessionProvider } from "@/components/AuthSessionProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { auth } from "@/lib/auth";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "DeCasa OS",
  description: "Sistema Operacional Comercial Inteligente — DeCasa Esquadrias",
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('decasa-theme');if(t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <ThemeProvider>
          <AuthSessionProvider>
            <header className="border-b border-slate-200 bg-white">
              <div className="mx-auto flex max-w-full items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
                <Link
                  href={session ? "/follow-ups" : "/login"}
                  className="text-lg font-semibold tracking-tight text-slate-900"
                >
                  DeCasa OS
                </Link>
                <div className="flex items-center gap-2 sm:gap-3">
                  <ThemeToggle />
                  <AppNav userName={session?.user?.name} />
                </div>
              </div>
            </header>
            <main className="mx-auto max-w-full px-4 py-8 sm:px-6 lg:px-8">
              {children}
            </main>
          </AuthSessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

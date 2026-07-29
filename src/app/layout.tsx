import type { Metadata } from "next";
import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import { AuthSessionProvider } from "@/components/AuthSessionProvider";
import { auth } from "@/lib/auth";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "DeCasa OS",
  description: "Sistema Operacional Comercial Inteligente — DeCasa Esquadrias",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <AuthSessionProvider>
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-full items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
              <Link
                href={session ? "/follow-ups" : "/login"}
                className="text-lg font-semibold tracking-tight text-slate-900"
              >
                DeCasa OS
              </Link>
              <AppNav userName={session?.user?.name} />
            </div>
          </header>
          <main className="mx-auto max-w-full px-4 py-8 sm:px-6 lg:px-8">
            {children}
          </main>
        </AuthSessionProvider>
      </body>
    </html>
  );
}

import type { UserRole } from "@prisma/client";
import type { NextAuthConfig } from "next-auth";

/**
 * Edge-compatible Auth.js config (no Prisma / bcrypt).
 * Used by middleware; full Credentials provider lives in auth.ts.
 */
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  providers: [],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? token.sub ?? "";
        if (token.role) {
          session.user.role = token.role as UserRole;
        }
      }
      return session;
    },
  },
} satisfies NextAuthConfig;

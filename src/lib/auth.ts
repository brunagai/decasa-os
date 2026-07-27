/**
 * Auth temporarily disabled for Stage 8.
 * NextAuth will return in a later authentication stage.
 */

export const auth = async () => null;
export const signIn = async () => undefined;
export const signOut = async () => undefined;
export const handlers = {
  GET: async () => new Response("Auth disabled", { status: 501 }),
  POST: async () => new Response("Auth disabled", { status: 501 }),
};

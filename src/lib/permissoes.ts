/**
 * Permissions temporarily disabled for Stage 8 (auth off).
 */
export async function exigirPapel(_papeis: string[] = []) {
  return { id: "anonymous", papel: "ADMIN" };
}

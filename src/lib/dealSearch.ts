/**
 * Client-side Kanban search used by the Funil page.
 * Matches by customer name (substring, case-insensitive) or phone digits.
 */
export type DealSearchLead = {
  name?: string | null;
  phone?: string | null;
};

export type DealSearchItem = {
  lead?: DealSearchLead | null;
};

export function filterDealsBySearch<T extends DealSearchItem>(
  deals: T[],
  search: string
): T[] {
  const query = search.trim().toLowerCase();
  const phoneQuery = search.replace(/\D/g, "");

  if (!query && !phoneQuery) return deals;

  return deals.filter((deal) => {
    const name = (deal.lead?.name ?? "").toLowerCase();
    const phone = (deal.lead?.phone ?? "").replace(/\D/g, "");

    const nameMatch = query.length > 0 && name.includes(query);
    const phoneMatch = phoneQuery.length > 0 && phone.includes(phoneQuery);

    return nameMatch || phoneMatch;
  });
}

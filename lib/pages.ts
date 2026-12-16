// Supabase întoarce cel mult 1000 de rânduri la o cerere. Peste atât, restul lipsește fără nicio eroare.

export const PAGE = 1000;
/** Oprire de siguranță: 20.000 de rânduri. */
const MAX_PAGES = 20;

interface Result<Row, Failure> {
  data: Row[] | null;
  error: Failure | null;
}

/** Cere paginile pe rând până la ultima. Un rând mutat între pagini de o inserare apare o singură dată. */
export async function loadAllPages<Row extends { id: string }, Failure>(
  request: (from: number, to: number) => PromiseLike<Result<Row, Failure>>,
): Promise<Result<Row, Failure>> {
  const rows = new Map<string, Row>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await request(page * PAGE, (page + 1) * PAGE - 1);
    if (error) return { data: null, error };
    for (const row of data ?? []) rows.set(row.id, row);
    if ((data?.length ?? 0) < PAGE) break;
  }
  return { data: [...rows.values()], error: null };
}

// Database reads for update-search-area. Takes any client with .rpc() so
// index.ts (Deno) and the integration test (Node) share the same code.
// Saving the circle is added with the storage columns from 7.1 (#47).
import type { ConfirmedSighting } from '../_shared/searchCircle.ts';

type RpcClient = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

type Row = { lat: number; lng: number; seen_at: string };

export function createLoaders(client: RpcClient) {
  return {
    async loadConfirmedSightings(
      reportId: string,
    ): Promise<ConfirmedSighting[]> {
      const { data, error } = await client.rpc('confirmed_sightings', {
        p_report_id: reportId,
      });
      if (error) throw new Error(`confirmed_sightings: ${error.message}`);
      return ((data ?? []) as Row[]).map((row) => ({
        lat: row.lat,
        lng: row.lng,
        seenAt: row.seen_at,
      }));
    },
  };
}

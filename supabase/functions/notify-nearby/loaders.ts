// Database reads for notify-nearby, via the service-role-only SQL functions in
// migration 20261211120000_alert_queries.sql. Takes any client with .rpc() so
// index.ts (Deno) and the integration test (Node) share the same code.
import type {
  AlertCandidate,
  StoredSubscription,
} from '../_shared/recipients.ts';
import type { ReportForAlert } from './handler.ts';

type RpcResult = PromiseLike<{
  data: unknown;
  error: { message: string } | null;
}>;
export type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => RpcResult;
};
export type DeleteClient = {
  from: (table: 'push_subscriptions') => {
    delete: () => {
      eq: (
        column: 'endpoint',
        value: string,
      ) => PromiseLike<{ error: { message: string } | null }>;
    };
  };
};

type ReportRow = {
  id: string;
  owner_id: string;
  status: string;
  lat: number;
  lng: number;
  pet_name: string;
  species: string;
};

type CandidateRow = {
  user_id: string;
  home_lat: number | null;
  home_lng: number | null;
  alert_radius_miles: number;
  subscriptions: StoredSubscription[] | null;
};

async function rows<T>(
  client: RpcClient,
  fn: string,
  reportId: string,
): Promise<T[]> {
  const { data, error } = await client.rpc(fn, { p_report_id: reportId });
  if (error) throw new Error(`${fn}: ${error.message}`);
  return (data ?? []) as T[];
}

export function createLoaders(client: RpcClient & DeleteClient) {
  return {
    async loadReport(reportId: string): Promise<ReportForAlert | null> {
      const [row] = await rows<ReportRow>(client, 'alert_report', reportId);
      if (!row) return null;
      return {
        id: row.id,
        ownerId: row.owner_id,
        status: row.status,
        location: { lat: row.lat, lng: row.lng },
        petName: row.pet_name,
        species: row.species,
      };
    },

    async loadCandidates(reportId: string): Promise<AlertCandidate[]> {
      const list = await rows<CandidateRow>(
        client,
        'alert_candidates',
        reportId,
      );
      return list.map((row) => ({
        userId: row.user_id,
        home:
          row.home_lat == null || row.home_lng == null
            ? null
            : { lat: row.home_lat, lng: row.home_lng },
        radiusMiles: Number(row.alert_radius_miles),
        subscriptions: row.subscriptions ?? [],
      }));
    },

    async deleteSubscription(endpoint: string): Promise<void> {
      const { error } = await client
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', endpoint);
      if (error) throw new Error(`delete subscription: ${error.message}`);
    },
  };
}

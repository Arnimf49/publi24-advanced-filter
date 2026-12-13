import {supabaseClient} from '../supabase/supabaseClient';

export type DonationChain = 'solana' | 'bitcoin';
export type DonationAssetSymbol = 'SOL' | 'BTC';
export type DonationPaymentMethod = 'rampnetwork' | 'revolut' | 'crypto-device' | 'other';

export interface DonationIntent {
  id: string;
  publicId: string;
  chain: DonationChain;
  asset: DonationAssetSymbol;
  kind: string;
  decimals: number;
  donorName: string;
  recipient: string;
  recommendedMin: string;
  recommendedMinRaw: string;
  isTest: boolean;
  paymentUri: string;
  expiresAt: string;
}

export interface LeaderboardEntry {
  name: string;
  name_normalized: string;
  total_ron: string;
  donation_count: number;
}

export interface DonorNameEntry {
  name: string;
  name_normalized: string;
  is_donor: boolean;
}

export interface LeaderboardSelf {
  entry: LeaderboardEntry;
  rank: number;
}

export interface LeaderboardRow {
  entry: LeaderboardEntry;
  rank: number;
}

export interface CreateDonationIntentInput {
  chain: DonationChain;
  asset: DonationAssetSymbol;
  donorName: string;
}

export type DonationApiResult<T> =
  | {ok: true; data: T}
  | {ok: false; code: string; message: string};

interface LeaderboardQuery {
  limit: number;
  offset?: number;
  query?: string;
}

const DONATIONS_PROFILE = 'donations_api';
const LEADERBOARD_COLUMNS = 'name,name_normalized,total_ron,donation_count';
const DONOR_NAME_COLUMNS = 'name,name_normalized,is_donor';

const profileHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
  'Accept-Profile': DONATIONS_PROFILE,
  ...extra,
});

async function readError(response: Response): Promise<{code: string; message: string}> {
  try {
    const body = await response.json();
    const code = body?.error?.code || body?.code;
    const message = body?.error?.message || body?.message;

    if (typeof code === 'string' || typeof message === 'string') {
      return {
        code: typeof code === 'string' ? code : `http_${response.status}`,
        message: typeof message === 'string' ? message : `HTTP ${response.status}`,
      };
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      console.error('Failed to parse donation API error response:', error);
    }
  }

  return {code: `http_${response.status}`, message: `HTTP ${response.status}`};
}

async function getJson<T>(path: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await supabaseClient.request(path, {
    method: 'GET',
    headers: profileHeaders(headers),
  });

  if (!response.ok) {
    const error = await readError(response);
    throw new DonationRequestError(error.code, error.message);
  }

  return response.json() as Promise<T>;
}

class DonationRequestError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'DonationRequestError';
    this.code = code;
  }
}

const buildQuery = (params: Record<string, string | number | undefined>): string => {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      search.set(key, String(value));
    }
  }

  return search.toString();
};

export const donationsClient = {
  async getCampaignTotalRon(): Promise<number> {
    const query = buildQuery({select: 'total_ron'});
    const rows = await getJson<Array<{total_ron: string}>>(`/rest/v1/donation_asset_totals?${query}`);

    return rows.reduce((total, row) => total + Number(row.total_ron || 0), 0);
  },

  async getLeaderboard({limit, offset = 0, query}: LeaderboardQuery): Promise<LeaderboardEntry[]> {
    const params: Record<string, string | number> = {
      select: LEADERBOARD_COLUMNS,
      order: 'total_ron.desc,name.asc',
      limit,
      offset,
    };

    const search = query?.trim();
    if (search) {
      params.name = `ilike.*${search}*`;
    }

    return getJson<LeaderboardEntry[]>(`/rest/v1/donor_totals?${buildQuery(params)}`);
  },

  async getDonor(nameNormalized: string): Promise<LeaderboardEntry | null> {
    const query = buildQuery({
      select: LEADERBOARD_COLUMNS,
      name_normalized: `eq.${nameNormalized}`,
      limit: 1,
    });
    const rows = await getJson<LeaderboardEntry[]>(`/rest/v1/donor_totals?${query}`);

    return rows[0] ?? null;
  },

  async getDonorRankAbove(totalRon: string): Promise<number> {
    const query = buildQuery({
      select: 'name',
      total_ron: `gt.${totalRon}`,
      limit: 1,
    });
    const response = await supabaseClient.request(`/rest/v1/donor_totals?${query}`, {
      method: 'GET',
      headers: profileHeaders({'Prefer': 'count=exact'}),
    });

    if (!response.ok) {
      const error = await readError(response);
      throw new DonationRequestError(error.code, error.message);
    }

    const contentRange = response.headers.get('content-range');
    const match = contentRange?.match(/\/(\d+)$/);
    if (match) {
      return Number(match[1]);
    }

    const fallbackRows = await getJson<Array<{name: string}>>(`/rest/v1/donor_totals?${buildQuery({
      select: 'name',
      total_ron: `gt.${totalRon}`,
    })}`);

    return fallbackRows.length;
  },

  async checkDonorName(nameNormalized: string): Promise<DonorNameEntry[]> {
    const query = buildQuery({
      select: DONOR_NAME_COLUMNS,
      name_normalized: `eq.${nameNormalized}`,
      limit: 1,
    });

    return getJson<DonorNameEntry[]>(`/rest/v1/donor_names?${query}`);
  },

  async createIntent(input: CreateDonationIntentInput): Promise<DonationApiResult<DonationIntent>> {
    try {
      const response = await supabaseClient.request('/functions/v1/donations-api/intents', {
        method: 'POST',
        body: JSON.stringify(input),
      });

      if (!response.ok) {
        const error = await readError(response);
        return {ok: false, code: error.code, message: error.message};
      }

      return {ok: true, data: await response.json() as DonationIntent};
    } catch (error) {
      console.error('Failed to create donation intent:', error);
      return {
        ok: false,
        code: 'network_error',
        message: 'Eroare de rețea. Încearcă din nou.',
      };
    }
  },

  async cancelIntent(publicId: string): Promise<DonationApiResult<{publicId: string; status: string}>> {
    try {
      const response = await supabaseClient.request(
        `/functions/v1/donations-api/intents/${encodeURIComponent(publicId)}/cancel`,
        {method: 'POST'},
      );

      if (!response.ok) {
        const error = await readError(response);
        return {ok: false, code: error.code, message: error.message};
      }

      return {ok: true, data: await response.json() as {publicId: string; status: string}};
    } catch (error) {
      console.error('Failed to cancel donation intent:', error);
      return {
        ok: false,
        code: 'network_error',
        message: 'Eroare de rețea. Încearcă din nou.',
      };
    }
  },
};

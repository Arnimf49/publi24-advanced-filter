import type {Page, Route} from 'playwright-core';
import type {DonationIntent, LeaderboardEntry} from '../../src/common/donations/donationsClient';
import type {SavedDonationIntent} from '../../src/common/donations/donationStorage';

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': 'content-range',
};

export interface MockDonationsOptions {
  totalRon?: string;
  leaderboard?: LeaderboardEntry[];
  donorNames?: Record<string, {name: string; is_donor: boolean}>;
  pauseBeforeLeaderboardResponse?: boolean;
  leaderboardDelayMs?: number;
  createError?: {status: number; code: string; message?: string};
  createDelayMs?: number;
  cancelError?: {status: number; code: string; message?: string};
  cancelDelayMs?: number;
}

export interface MockDonationsController {
  options: MockDonationsOptions;
  leaderboard: LeaderboardEntry[];
  createRequests: Array<Record<string, unknown>>;
  cancelRequests: string[];
  leaderboardRequests: string[];
  nameChecks: string[];
}

const jsonHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
  ...CORS_HEADERS,
  'content-type': 'application/json',
  ...extra,
});

const readBody = (route: Route): Record<string, unknown> => {
  try {
    return route.request().postDataJSON() as Record<string, unknown>;
  } catch (error) {
    console.error('Could not parse mocked request body:', error);
    return {};
  }
};

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function entry(name: string, totalRon: string, donationCount = 1): LeaderboardEntry {
  return {
    name,
    name_normalized: name.normalize('NFKC').trim().toLowerCase(),
    total_ron: totalRon,
    donation_count: donationCount,
  };
}

export function makeIntent(overrides: Partial<DonationIntent> = {}): DonationIntent {
  return {
    id: 'intent-id',
    publicId: '8f3a9c2d1e4b6a7c8d9e0f12a1b2c3d4',
    chain: 'solana',
    asset: 'SOL',
    kind: 'native',
    decimals: 9,
    donorName: 'Alice',
    recipient: 'TestDepositAddress1111111111111111111111111',
    recommendedMin: '0.01',
    recommendedMinRaw: '10000000',
    isTest: false,
    paymentUri: 'solana:TestDepositAddress1111111111111111111111111?message=Donation',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

export function pendingDonation(overrides: Partial<SavedDonationIntent> = {}): SavedDonationIntent {
  return {
    intent: makeIntent(),
    paymentMethod: 'revolut',
    nameAlreadyDonor: false,
    savedAt: Date.now(),
    ...overrides,
  };
}

async function handleLeaderboard(route: Route, controller: MockDonationsController, page: Page): Promise<void> {
  const url = new URL(route.request().url());
  const params = url.searchParams;
  const all = controller.leaderboard;
  controller.leaderboardRequests.push(url.pathname + url.search);

  const isInitialPage = !params.get('name')
    && !params.get('name_normalized')
    && !params.get('total_ron')
    && (params.get('offset') ?? '0') === '0';

  if (isInitialPage && controller.options.pauseBeforeLeaderboardResponse) {
    await page.pause();
  }

  if (controller.options.leaderboardDelayMs) {
    await delay(controller.options.leaderboardDelayMs);
  }

  if (params.get('total_ron')?.startsWith('gt.')) {
    const threshold = Number(params.get('total_ron')!.slice(3));
    const count = all.filter(row => Number(row.total_ron) > threshold).length;

    await route.fulfill({
      status: 200,
      headers: jsonHeaders({'content-range': `0-0/${count}`}),
      body: JSON.stringify(all.slice(0, 1)),
    });
    return;
  }

  if (params.get('name_normalized')?.startsWith('eq.')) {
    const name = params.get('name_normalized')!.slice(3);
    const row = all.find(item => item.name_normalized === name);
    await route.fulfill({
      status: 200,
      headers: jsonHeaders(),
      body: JSON.stringify(row ? [row] : []),
    });
    return;
  }

  let rows = all;
  const nameFilter = params.get('name');
  if (nameFilter?.startsWith('ilike.')) {
    const needle = nameFilter.slice('ilike.'.length).replace(/\*/g, '').toLowerCase();
    rows = rows.filter(row => row.name_normalized.includes(needle));
  }

  const offset = Number(params.get('offset') || 0);
  const limit = Number(params.get('limit') || 20);

  await route.fulfill({
    status: 200,
    headers: jsonHeaders(),
    body: JSON.stringify(rows.slice(offset, offset + limit)),
  });
}

export function mockDonationsBackend(page: Page, options: MockDonationsOptions = {}): MockDonationsController {
  const controller: MockDonationsController = {
    options,
    leaderboard: options.leaderboard ?? [],
    createRequests: [],
    cancelRequests: [],
    leaderboardRequests: [],
    nameChecks: [],
  };

  page.route('**/rest/v1/donation_asset_totals**', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({status: 204, headers: CORS_HEADERS});
      return;
    }

    await route.fulfill({
      status: 200,
      headers: jsonHeaders(),
      body: JSON.stringify([{total_ron: options.totalRon ?? '0.00'}]),
    });
  });

  page.route('**/rest/v1/donor_totals**', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({status: 204, headers: CORS_HEADERS});
      return;
    }

    await handleLeaderboard(route, controller, page);
  });

  page.route('**/rest/v1/donor_names**', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({status: 204, headers: CORS_HEADERS});
      return;
    }

    const url = new URL(route.request().url());
    const filter = url.searchParams.get('name_normalized') || '';
    const name = filter.startsWith('eq.') ? filter.slice(3) : '';
    controller.nameChecks.push(name);

    const found = options.donorNames?.[name];
    const body = found
      ? [{name: found.name, name_normalized: name, is_donor: found.is_donor}]
      : [];

    await route.fulfill({
      status: 200,
      headers: jsonHeaders(),
      body: JSON.stringify(body),
    });
  });

  page.route('**/functions/v1/donations-api/intents', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({status: 204, headers: CORS_HEADERS});
      return;
    }

    const body = readBody(route);
    controller.createRequests.push(body);

    if (options.createDelayMs) {
      await delay(options.createDelayMs);
    }

    if (options.createError) {
      await route.fulfill({
        status: options.createError.status,
        headers: jsonHeaders(),
        body: JSON.stringify({
          error: {
            code: options.createError.code,
            message: options.createError.message || options.createError.code,
          },
        }),
      });
      return;
    }

    const chain = body.chain === 'bitcoin' ? 'bitcoin' : 'solana';
    const intent = makeIntent({
      chain,
      asset: chain === 'bitcoin' ? 'BTC' : 'SOL',
      decimals: chain === 'bitcoin' ? 8 : 9,
      donorName: String(body.donorName || ''),
      recipient: chain === 'bitcoin'
        ? 'bc1qtestdepositaddress0000000000000000000000'
        : 'TestDepositAddress1111111111111111111111111',
      paymentUri: chain === 'bitcoin'
        ? 'bitcoin:bc1qtestdepositaddress0000000000000000000000?message=Donation'
        : 'solana:TestDepositAddress1111111111111111111111111?message=Donation',
    });

    await route.fulfill({
      status: 201,
      headers: jsonHeaders(),
      body: JSON.stringify(intent),
    });
  });

  page.route('**/functions/v1/donations-api/intents/*/cancel', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({status: 204, headers: CORS_HEADERS});
      return;
    }

    const url = new URL(route.request().url());
    const parts = url.pathname.split('/');
    const publicId = parts[parts.length - 2] || '';
    controller.cancelRequests.push(publicId);

    if (options.cancelDelayMs) {
      await delay(options.cancelDelayMs);
    }

    if (options.cancelError) {
      await route.fulfill({
        status: options.cancelError.status,
        headers: jsonHeaders(),
        body: JSON.stringify({
          error: {
            code: options.cancelError.code,
            message: options.cancelError.message || options.cancelError.code,
          },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      headers: jsonHeaders(),
      body: JSON.stringify({publicId, status: 'cancelled', cancelledAt: new Date().toISOString()}),
    });
  });

  return controller;
}

export async function seedPendingDonation(page: Page, pending: SavedDonationIntent): Promise<void> {
  await page.evaluate(data => {
    localStorage.setItem('ww:donation:pending-intent', JSON.stringify(data));
  }, pending);
}

export async function seedDonorName(page: Page, name: string): Promise<void> {
  await page.evaluate(data => {
    localStorage.setItem('ww:donation:donor-name', data);
  }, name);
}

export async function readDonationStorage(page: Page): Promise<{
  donorName: string | null;
  pending: SavedDonationIntent | null;
}> {
  return page.evaluate(() => {
    const pendingRaw = localStorage.getItem('ww:donation:pending-intent');
    let pending: SavedDonationIntent | null = null;

    if (pendingRaw) {
      try {
        pending = JSON.parse(pendingRaw) as SavedDonationIntent;
      } catch (error) {
        console.error('Could not parse pending donation in test.', error);
      }
    }

    return {
      donorName: localStorage.getItem('ww:donation:donor-name'),
      pending,
    };
  });
}

export async function openDonationModal(page: Page): Promise<void> {
  const filtersClose = page.locator('.search-filters-modal .js-search-filters-modal-close-button');
  if (await filtersClose.isVisible()) {
    await filtersClose.click();
  }

  await page.locator('[data-wwid="menu-button"]').click();
  await page.locator('[data-wwid="donation-button"]').click();
}

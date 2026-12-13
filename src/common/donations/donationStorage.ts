import type {DonationIntent, DonationPaymentMethod} from './donationsClient';

const DONOR_NAME_KEY = 'ww:donation:donor-name';
const PENDING_INTENT_KEY = 'ww:donation:pending-intent';

export interface SavedDonationIntent {
  intent: DonationIntent;
  paymentMethod: DonationPaymentMethod;
  nameAlreadyDonor: boolean;
  savedAt: number;
}

const isDonationIntent = (value: unknown): value is DonationIntent => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const intent = value as Partial<DonationIntent>;
  return typeof intent.publicId === 'string'
    && typeof intent.recipient === 'string'
    && typeof intent.expiresAt === 'string'
    && (intent.chain === 'solana' || intent.chain === 'bitcoin')
    && typeof intent.donorName === 'string';
};

const isPaymentMethod = (value: unknown): value is DonationPaymentMethod => {
  return value === 'rampnetwork' || value === 'revolut' || value === 'crypto-device' || value === 'other';
};

const parseSavedIntent = (raw: string): SavedDonationIntent | null => {
  try {
    const parsed = JSON.parse(raw) as Partial<SavedDonationIntent>;

    if (
      !isDonationIntent(parsed.intent)
      || !isPaymentMethod(parsed.paymentMethod)
      || typeof parsed.nameAlreadyDonor !== 'boolean'
    ) {
      return null;
    }

    return {
      intent: parsed.intent,
      paymentMethod: parsed.paymentMethod,
      nameAlreadyDonor: parsed.nameAlreadyDonor,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      console.error('Failed to parse saved donation intent:', error);
    }
    return null;
  }
};

export const donationStorage = {
  getDonorName(): string | null {
    return localStorage.getItem(DONOR_NAME_KEY);
  },

  saveDonorName(name: string): void {
    localStorage.setItem(DONOR_NAME_KEY, name);
  },

  clearDonorName(): void {
    localStorage.removeItem(DONOR_NAME_KEY);
  },

  getExpiredIntent(): SavedDonationIntent | null {
    const raw = localStorage.getItem(PENDING_INTENT_KEY);
    if (!raw) {
      return null;
    }

    const pending = parseSavedIntent(raw);
    if (!pending) {
      localStorage.removeItem(PENDING_INTENT_KEY);
      return null;
    }

    if (new Date(pending.intent.expiresAt).getTime() > Date.now()) {
      return null;
    }

    localStorage.removeItem(PENDING_INTENT_KEY);
    return pending;
  },

  getPendingIntent(): SavedDonationIntent | null {
    const raw = localStorage.getItem(PENDING_INTENT_KEY);
    if (!raw) {
      return null;
    }

    const pending = parseSavedIntent(raw);
    if (!pending) {
      localStorage.removeItem(PENDING_INTENT_KEY);
      return null;
    }

    if (new Date(pending.intent.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(PENDING_INTENT_KEY);
      return null;
    }

    return pending;
  },

  savePendingIntent(pending: SavedDonationIntent): void {
    localStorage.setItem(PENDING_INTENT_KEY, JSON.stringify(pending));
  },

  clearPendingIntent(): void {
    localStorage.removeItem(PENDING_INTENT_KEY);
  },
};

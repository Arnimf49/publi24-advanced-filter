export const DONOR_NAME_MAX_LENGTH = 30;

const normalize = (name: string): string => name.normalize('NFKC').trim();

export const donorName = {
  normalize(name: string): string {
    return normalize(name);
  },

  normalizeForComparison(name: string): string {
    return normalize(name).toLowerCase();
  },

  isValid(name: string): boolean {
    const normalized = normalize(name);
    return normalized.length >= 1 && normalized.length <= DONOR_NAME_MAX_LENGTH;
  },

  getValidationError(name: string): string | null {
    const normalized = normalize(name);

    if (normalized.length < 1) {
      return 'Introdu un nume.';
    }

    if (normalized.length > DONOR_NAME_MAX_LENGTH) {
      return `Numele poate avea maximum ${DONOR_NAME_MAX_LENGTH} de caractere.`;
    }

    return null;
  },
};

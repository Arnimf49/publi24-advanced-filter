import {expect, test} from '@playwright/test';
import {donorName} from '../../src/common/donations/donorName';
import {donationFormat} from '../../src/common/donations/donationFormat';
import {donationErrors} from '../../src/common/donations/donationErrors';

test.describe('donorName', () => {
  test('normalizes like the backend (NFKC, trim, lowercase comparison).', () => {
    expect(donorName.normalize('  Alice  ')).toBe('Alice');
    expect(donorName.normalize('Ａｌｉｃｅ')).toBe('Alice');
    expect(donorName.normalizeForComparison('  ȘTEFAN  ')).toBe('ștefan');
  });

  test('accepts any characters between 1 and 30 trimmed characters.', () => {
    expect(donorName.isValid('A')).toBe(true);
    expect(donorName.isValid('  A  ')).toBe(true);
    expect(donorName.isValid('nume cu spații & simboluri!')).toBe(true);
    expect(donorName.isValid('ăâîșț')).toBe(true);
    expect(donorName.isValid('a'.repeat(30))).toBe(true);
  });

  test('rejects empty and overly long names.', () => {
    expect(donorName.isValid('')).toBe(false);
    expect(donorName.isValid('   ')).toBe(false);
    expect(donorName.isValid('a'.repeat(31))).toBe(false);
    expect(donorName.getValidationError('')).toBe('Introdu un nume.');
    expect(donorName.getValidationError('a'.repeat(31))).toContain('maximum 30');
    expect(donorName.getValidationError('Valid Name')).toBeNull();
  });
});

test.describe('donationFormat', () => {
  test('formats RON amounts in Romanian locale.', () => {
    expect(donationFormat.ron(0)).toBe('0,00 RON');
    expect(donationFormat.ron('1234.5')).toBe('1.234,50 RON');
    expect(donationFormat.ron('not-a-number')).toBe('0,00 RON');
  });

  test('formats large counters with grouping.', () => {
    expect(donationFormat.number(66929)).toBe('66.929');
  });

  test('uses chain-specific processing times.', () => {
    expect(donationFormat.processingTime('solana')).toBe('10 minute');
    expect(donationFormat.processingTime('bitcoin')).toBe('2 ore');
  });
});

test.describe('donationErrors', () => {
  test('maps known backend codes to Romanian messages.', () => {
    expect(donationErrors.getMessage('invalid_donor_name')).toContain('între 1 și 30');
    expect(donationErrors.getMessage('rate_limited')).toContain('limita de cereri');
    expect(donationErrors.getMessage('address_pool_exhausted')).toContain('adrese de plată');
    expect(donationErrors.getMessage('intent_not_cancellable')).toContain('nu mai poate fi anulată');
  });

  test('falls back to the backend or generic message for unknown codes.', () => {
    expect(donationErrors.getMessage('unknown_code', 'Backend message')).toBe('Backend message');
    expect(donationErrors.getMessage('unknown_code')).toBe('A apărut o eroare. Încearcă din nou.');
  });
});

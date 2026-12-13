const ronFormatter = new Intl.NumberFormat('ro-RO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('ro-RO');

export const donationFormat = {
  ron(value: number | string): string {
    const amount = Number(value || 0);
    return `${ronFormatter.format(Number.isFinite(amount) ? amount : 0)} RON`;
  },

  number(value: number): string {
    return numberFormatter.format(value);
  },

  processingTime(chain: 'solana' | 'bitcoin'): string {
    return chain === 'bitcoin' ? '2 ore' : '10 minute';
  },
};

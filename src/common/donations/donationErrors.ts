const ERROR_MESSAGES: Record<string, string> = {
  invalid_donor_name: 'Numele nu este valid. Folosește între 1 și 30 de caractere.',
  validation_error: 'Datele trimise nu sunt valide. Verifică numele și încearcă din nou.',
  unsupported_chain: 'Metoda de plată nu este disponibilă momentan.',
  unsupported_asset: 'Metoda de plată nu este disponibilă momentan.',
  rate_limited: 'Ai atins limita de cereri pentru donații. Încearcă din nou mai târziu.',
  address_pool_exhausted: 'Nu sunt adrese de plată disponibile momentan. Încearcă din nou în curând.',
  database_error: 'A apărut o eroare la server. Încearcă din nou.',
  internal_error: 'A apărut o eroare la server. Încearcă din nou.',
  intent_not_found: 'Donația nu a fost găsită.',
  intent_not_cancellable: 'Donația nu mai poate fi anulată.',
  idempotency_conflict: 'Cererea a fost deja trimisă. Reîncarcă modalul și încearcă din nou.',
  invalid_public_id: 'Donația nu a fost găsită.',
  network_error: 'Eroare de rețea. Încearcă din nou.',
};

export const donationErrors = {
  getMessage(code: string, fallback?: string): string {
    return ERROR_MESSAGES[code] ?? fallback ?? 'A apărut o eroare. Încearcă din nou.';
  },
};

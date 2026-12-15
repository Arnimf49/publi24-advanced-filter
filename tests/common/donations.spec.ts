import {expect, test} from '../helpers/fixture';
import {donationsTestEnv} from '../helpers/donationsTestEnv';
import {
  entry,
  mockDonationsBackend,
  openDonationModal,
  pendingDonation,
  readDonationStorage,
  seedDonorName,
  seedPendingDonation,
} from '../helpers/donationsMocks';

const modalLocator = '[data-wwid="donation-modal"]';
const rowsLocator = '[data-wwid="donation-leaderboard-row"]';

test('Donation main screen shows stats, total, leaderboard, search and load more.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);

  const leaderboard = Array.from({length: 25}, (_, index) => entry(`Donor ${index + 1}`, `${100 - index}.00`));
  mockDonationsBackend(page, {
    totalRon: '1234.56',
    leaderboard,
    leaderboardDelayMs: 500,
    pauseBeforeLeaderboardResponse: process.env.DONATIONS_REVIEW === '1',
  });

  await openDonationModal(page);
  const modal = page.locator(modalLocator);

  await expect(modal.locator('[data-wwid="donation-leaderboard-loading"]')).toBeVisible();

  await expect(modal.locator('[data-wwid="donation-stats"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-stats"]')).toContainText('ore dezvoltare');
  await expect(modal.locator('[data-wwid="donation-stats"]')).toContainText('utilizatori lunar');
  await expect(modal.locator('[data-wwid="donation-stats"]')).toContainText('versiuni');
  await expect(modal.locator('[data-wwid="donation-stats"]')).toContainText('linii de cod');
  await expect(modal.locator('[data-wwid="donation-stats"]')).toContainText('teste');

  await expect(modal.locator('[data-wwid="donation-total"]')).toContainText('1.234,56 RON');
  await expect(modal.locator(rowsLocator)).toHaveCount(20);
  await expect(modal.locator(rowsLocator).first()).toContainText('#1');
  await expect(modal.locator(rowsLocator).first()).toContainText('Donor 1');
  await donationsTestEnv.pauseForReview(page);

  await modal.locator('[data-wwid="donation-search"]').fill('Donor 2');
  await expect(modal.locator(rowsLocator)).toHaveCount(7);
  await expect(modal.locator(rowsLocator).first()).toContainText('Donor 2');

  await modal.locator('[data-wwid="donation-search"]').fill('');
  await expect(modal.locator(rowsLocator)).toHaveCount(20);

  await modal.locator('[data-wwid="donation-load-more"]').click();
  await expect(modal.locator(rowsLocator)).toHaveCount(25);
  await expect(modal.locator('[data-wwid="donation-load-more"]')).not.toBeVisible();
});

test('Donation main screen shows an empty message when there are no donations.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  mockDonationsBackend(page, {totalRon: '0.00', leaderboard: []});

  await openDonationModal(page);
  const modal = page.locator(modalLocator);

  await expect(modal.locator('[data-wwid="donation-total"]')).toContainText('0,00 RON');
  await expect(modal.locator('[data-wwid="donation-leaderboard-empty"]')).toContainText('Nicio donație încă');
  await donationsTestEnv.pauseForReview(page);
});

test('Expired pending donation is discarded and its address is shown as a reference warning.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  mockDonationsBackend(page);

  const base = pendingDonation();
  const expired = pendingDonation({
    intent: {
      ...base.intent,
      expiresAt: new Date(Date.now() - 60 * 1000).toISOString(),
    },
  });
  await seedPendingDonation(page, expired);

  await openDonationModal(page);
  const modal = page.locator(modalLocator);

  await expect(modal.locator('[data-wwid="donation-main-screen"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-pending-screen"]')).not.toBeVisible();

  const notice = modal.locator('[data-wwid="donation-expired-notice"]');
  await expect(notice).toContainText('a expirat după 24 de ore');
  await expect(notice).toContainText(expired.intent.recipient);
  await donationsTestEnv.pauseForReview(page);

  const storage = await readDonationStorage(page);
  expect(storage.pending).toBeNull();
});

test('Donation intent form validates name/checkboxes and shows duplicate name warning.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);

  const backend = mockDonationsBackend(page, {
    donorNames: {
      alice: {name: 'Alice', is_donor: true},
    },
  });

  await openDonationModal(page);
  const modal = page.locator(modalLocator);

  await modal.locator('[data-wwid="donation-open-intent"]').click();
  await expect(modal.locator('[data-wwid="donation-intent-form"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-chain-option"][data-value="solana"] input')).toBeChecked();
  await expect(modal.locator('[data-wwid="donation-payment-method-option"][data-value="rampnetwork"] input')).toBeChecked();

  const continueButton = modal.locator('[data-wwid="donation-intent-continue"]');
  await expect(continueButton).toBeDisabled();

  await modal.locator('[data-wwid="donation-name-input"]').fill('Alice');
  await expect(modal.locator('[data-wwid="donation-name-warning"]')).toContainText('Cineva deja a folosit acest nume');
  await donationsTestEnv.pauseForReview(page);

  await modal.locator('[data-wwid="donation-name-input"]').fill('UniqueName');
  await expect(modal.locator('[data-wwid="donation-name-warning"]')).not.toBeVisible();

  await modal.locator('[data-wwid="donation-check-deadline"]').check();
  await expect(continueButton).toBeDisabled();

  await modal.locator('[data-wwid="donation-check-new-form"]').check();
  await expect(continueButton).toBeEnabled();

  await continueButton.click();

  const pendingScreen = modal.locator('[data-wwid="donation-pending-screen"]');
  await expect(pendingScreen).toBeVisible();
  await expect(pendingScreen).toContainText('Trimite cât SOL dorești');
  await expect(modal.locator('[data-wwid="donation-rampnetwork-instructions"]')).toBeVisible();
  expect(backend.createRequests).toHaveLength(1);
  expect(backend.createRequests[0]).toEqual({
    chain: 'solana',
    asset: 'SOL',
    donorName: 'UniqueName',
  });
});

test('Donation intent sends the selected chain and keeps the payment method UI-only.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  const backend = mockDonationsBackend(page);

  await openDonationModal(page);
  const modal = page.locator(modalLocator);
  await modal.locator('[data-wwid="donation-open-intent"]').click();

  await modal.locator('[data-wwid="donation-chain-option"][data-value="bitcoin"]').click();
  await modal.locator('[data-wwid="donation-payment-method-option"][data-value="crypto-device"]').click();
  await modal.locator('[data-wwid="donation-name-input"]').fill('a'.repeat(31));
  await expect(modal.locator('[data-wwid="donation-name-error"]')).toContainText('maximum 30');

  await modal.locator('[data-wwid="donation-name-input"]').fill('BitcoinUser');
  await modal.locator('[data-wwid="donation-check-deadline"]').check();
  await modal.locator('[data-wwid="donation-check-new-form"]').check();
  await modal.locator('[data-wwid="donation-intent-continue"]').click();

  await expect(modal.locator('[data-wwid="donation-pending-screen"]')).toContainText('Trimite cât BTC dorești');
  await expect(modal.locator('[data-wwid="donation-payment-tab"][data-value="crypto-device"]')).toHaveAttribute('aria-selected', 'true');
  expect(backend.createRequests[0]).toEqual({
    chain: 'bitcoin',
    asset: 'BTC',
    donorName: 'BitcoinUser',
  });
  await donationsTestEnv.pauseForReview(page);
});

test('Donation pending screen switches instructions and resumes after closing the modal.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  mockDonationsBackend(page);

  await openDonationModal(page);
  const modal = page.locator(modalLocator);

  await modal.locator('[data-wwid="donation-open-intent"]').click();
  await modal.locator('[data-wwid="donation-name-input"]').fill('ResumeUser');
  await modal.locator('[data-wwid="donation-check-deadline"]').check();
  await modal.locator('[data-wwid="donation-check-new-form"]').check();
  await modal.locator('[data-wwid="donation-intent-continue"]').click();

  await expect(modal.locator('[data-wwid="donation-pending-screen"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-rampnetwork-instructions"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-qr-image"]')).toBeVisible();
  await donationsTestEnv.pauseForReview(page);

  await modal.locator('[data-wwid="donation-payment-tab"][data-value="crypto-device"]').click();
  await expect(modal.locator('[data-wwid="donation-rampnetwork-instructions"]')).not.toBeVisible();
  await expect(modal.locator('[data-wwid="donation-address"]')).toHaveValue('TestDepositAddress1111111111111111111111111');

  await modal.locator('[data-wwid="donation-payment-tab"][data-value="other"]').click();
  await expect(modal.locator('[data-wwid="donation-address"]')).toBeVisible();

  await page.locator(`${modalLocator} [data-wwid="close"]`).click();
  await expect(page.locator(modalLocator)).not.toBeVisible();

  await openDonationModal(page);
  const reopened = page.locator(modalLocator);
  await expect(reopened.locator('[data-wwid="donation-pending-screen"]')).toBeVisible();
  await expect(reopened.locator('[data-wwid="donation-address"]')).toHaveValue('TestDepositAddress1111111111111111111111111');
});

test('Closing the donation intent form loses its state on reopen.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  mockDonationsBackend(page);

  await openDonationModal(page);
  let modal = page.locator(modalLocator);
  await modal.locator('[data-wwid="donation-open-intent"]').click();
  await modal.locator('[data-wwid="donation-name-input"]').fill('UnsavedFormName');

  await page.locator(`${modalLocator} [data-wwid="close"]`).click();
  await expect(page.locator(modalLocator)).not.toBeVisible();

  await openDonationModal(page);
  modal = page.locator(modalLocator);
  await modal.locator('[data-wwid="donation-open-intent"]').click();
  await expect(modal.locator('[data-wwid="donation-name-input"]')).toHaveValue('');
});

test('Cancelling a pending donation asks for confirmation, calls the API and shows a notice.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  const backend = mockDonationsBackend(page);

  const pending = pendingDonation({paymentMethod: 'other'});
  await seedPendingDonation(page, pending);

  await openDonationModal(page);
  const modal = page.locator(modalLocator);
  await expect(modal.locator('[data-wwid="donation-pending-screen"]')).toBeVisible();

  const cancelButton = modal.locator('[data-wwid="donation-cancel"]');
  await cancelButton.click();
  await expect(cancelButton).toHaveText('Ești sigur?');

  await cancelButton.click();
  await expect(modal.locator('[data-wwid="donation-main-screen"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-cancelled-notice"]')).toContainText('anulată cu succes');
  await donationsTestEnv.pauseForReview(page);
  expect(backend.cancelRequests).toEqual([pending.intent.publicId]);

  const storage = await readDonationStorage(page);
  expect(storage.pending).toBeNull();
});

test('Cancel errors are shown and the pending screen stays open.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  mockDonationsBackend(page, {
    cancelError: {status: 409, code: 'intent_not_cancellable'},
  });

  await seedPendingDonation(page, pendingDonation());
  await openDonationModal(page);

  const modal = page.locator(modalLocator);
  const cancelButton = modal.locator('[data-wwid="donation-cancel"]');
  await cancelButton.click();
  await cancelButton.click();

  await expect(modal.locator('[data-wwid="donation-pending-error"]')).toContainText('nu mai poate fi anulată');
  await expect(modal.locator('[data-wwid="donation-pending-screen"]')).toBeVisible();
  await donationsTestEnv.pauseForReview(page);
});

test('Confirming "Am trimis" saves the donor name and prepends the donor to the leaderboard.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);

  const leaderboard = [
    entry('First', '100.00'),
    entry('Second', '80.00'),
    entry('Third', '60.00'),
    entry('Alice', '40.00'),
    entry('Fifth', '20.00'),
  ];
  mockDonationsBackend(page, {totalRon: '300.00', leaderboard});

  await seedPendingDonation(page, pendingDonation({
    intent: {
      ...pendingDonation().intent,
      donorName: 'Alice',
    },
    nameAlreadyDonor: false,
  }));

  await openDonationModal(page);
  let modal = page.locator(modalLocator);
  const sentButton = modal.locator('[data-wwid="donation-sent"]');

  await sentButton.click();
  await expect(sentButton).toHaveText('Ești sigur?');
  await sentButton.click();

  await expect(modal.locator('[data-wwid="donation-success-screen"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-success-screen"]')).toContainText('10 minute');
  await expect(modal.locator('[data-wwid="donation-success-screen"]')).toContainText('numele tău va apărea în lista de donatori');
  await donationsTestEnv.pauseForReview(page);

  const storage = await readDonationStorage(page);
  expect(storage.donorName).toBe('Alice');
  expect(storage.pending).toBeNull();

  await modal.locator('[data-wwid="donation-success-close"]').click();
  await expect(page.locator(modalLocator)).not.toBeVisible();

  await openDonationModal(page);
  modal = page.locator(modalLocator);

  const rows = modal.locator(rowsLocator);
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toHaveAttribute('data-self', 'true');
  await expect(rows.first()).toContainText('#4');
  await expect(rows.first()).toContainText('Alice');
  await expect(modal.locator(`${rowsLocator}[data-donor-name="alice"]`)).toHaveCount(1);
  await donationsTestEnv.pauseForReview(page);

  await modal.locator('[data-wwid="donation-open-intent"]').click();
  await expect(modal.locator('[data-wwid="donation-name-input"]')).toHaveValue('Alice');
  await page.waitForTimeout(600);
  await expect(modal.locator('[data-wwid="donation-name-warning"]')).not.toBeVisible();
});

test('BTC confirmation uses the longer processing time and the existing-donor message.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  mockDonationsBackend(page);

  const base = pendingDonation();
  await seedPendingDonation(page, pendingDonation({
    intent: {
      ...base.intent,
      chain: 'bitcoin',
      asset: 'BTC',
      donorName: 'Alice',
    },
    nameAlreadyDonor: true,
  }));

  await openDonationModal(page);
  const modal = page.locator(modalLocator);

  await modal.locator('[data-wwid="donation-sent"]').click();
  await modal.locator('[data-wwid="donation-sent"]').click();

  await expect(modal.locator('[data-wwid="donation-success-screen"]')).toContainText('2 ore');
  await expect(modal.locator('[data-wwid="donation-success-screen"]')).toContainText('cantitatea donată va crește');
  await donationsTestEnv.pauseForReview(page);
});

test('A saved donor outside the first page is loaded separately with an exact rank.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);

  const leaderboard = [
    ...Array.from({length: 22}, (_, index) => entry(`Other ${index + 1}`, `${100 - index}.00`)),
    entry('Zed', '5.00'),
    entry('Low 1', '4.00'),
    entry('Low 2', '3.00'),
  ];

  mockDonationsBackend(page, {totalRon: '900.00', leaderboard});
  await seedDonorName(page, 'Zed');

  await openDonationModal(page);
  const modal = page.locator(modalLocator);
  const rows = modal.locator(rowsLocator);

  await expect(rows).toHaveCount(21);
  await expect(rows.first()).toHaveAttribute('data-self', 'true');
  await expect(rows.first()).toContainText('#23');
  await expect(rows.first()).toContainText('Zed');
  await donationsTestEnv.pauseForReview(page);

  await modal.locator('[data-wwid="donation-load-more"]').click();
  await expect(rows).toHaveCount(25);
  await expect(modal.locator(`${rowsLocator}[data-donor-name="zed"]`)).toHaveCount(1);
});

test('Donation intent API errors are displayed at the bottom of the form and retry works.', async ({page, context}) => {
  await donationsTestEnv.open(page, context);
  const backend = mockDonationsBackend(page, {
    createError: {status: 429, code: 'rate_limited'},
  });

  await openDonationModal(page);
  const modal = page.locator(modalLocator);
  await modal.locator('[data-wwid="donation-open-intent"]').click();
  await modal.locator('[data-wwid="donation-name-input"]').fill('RetryUser');
  await modal.locator('[data-wwid="donation-check-deadline"]').check();
  await modal.locator('[data-wwid="donation-check-new-form"]').check();
  await modal.locator('[data-wwid="donation-intent-continue"]').click();

  await expect(modal.locator('[data-wwid="donation-intent-error"]')).toContainText('Ai atins limita de cereri');
  await expect(modal.locator('[data-wwid="donation-intent-form"]')).toBeVisible();
  await donationsTestEnv.pauseForReview(page);

  backend.options.createError = undefined;
  await modal.locator('[data-wwid="donation-intent-continue"]').click();
  await expect(modal.locator('[data-wwid="donation-pending-screen"]')).toBeVisible();
});

test.describe('Donation mobile pending screen', () => {
  test.use({hasTouch: true, viewport: {width: 390, height: 844}});

  test('Mobile pending screen uses the mobile instructions and QR button instead of inline QR.', async ({page, context}) => {
    await donationsTestEnv.open(page, context);
    mockDonationsBackend(page);

    await seedPendingDonation(page, pendingDonation());
    await openDonationModal(page);
    const modal = page.locator(modalLocator);

    const pendingScreen = modal.locator('[data-wwid="donation-pending-screen"]');
    await expect(pendingScreen).toBeVisible();
    await expect(modal.locator('[data-wwid="donation-revolut-instructions"]')).toContainText('Introdu adresa la care trebuie să trimiți');
    await expect(modal.locator('[data-wwid="donation-qr-open"]')).toBeVisible();
    await expect(modal.locator('[data-wwid="donation-qr-image"]')).not.toBeVisible();
    await donationsTestEnv.pauseForReview(page);

    await modal.locator('[data-wwid="donation-qr-open"]').click();
    const qrModal = page.locator('[data-wwid="donation-qr-modal"]');
    await expect(qrModal).toBeVisible();
    await expect(qrModal.locator('[data-wwid="donation-qr-image"]')).toBeVisible();
    await donationsTestEnv.pauseForReview(page);
  });
});

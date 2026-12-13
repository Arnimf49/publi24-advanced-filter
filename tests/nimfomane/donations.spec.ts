import {expect, test} from '../helpers/fixture';
import {entry, mockDonationsBackend} from '../helpers/donationsMocks';
import {donationsTestEnv} from '../helpers/donationsTestEnv';

const modalLocator = '[data-wwid="donation-modal"]';

test('Nimfomane integrates the donation menu entry last and opens the shared modal.', async ({page, context}) => {
  await donationsTestEnv.open(page, context, 'nimfomane');

  mockDonationsBackend(page, {
    totalRon: '42.50',
    leaderboard: [entry('Alice', '42.50')],
  });

  await page.locator('[data-wwid="menu-button"]').click();
  const donationButton = page.locator('[data-wwid="donation-button"]');
  await expect(donationButton).toBeVisible();
  await expect(donationButton).toContainText('Donații');

  const isLastMenuItem = await donationButton.evaluate(element => {
    return element === element.parentElement?.lastElementChild;
  });
  expect(isLastMenuItem).toBe(true);

  await donationButton.click();
  const modal = page.locator(modalLocator);

  await expect(modal).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-stats"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="donation-total"]')).toContainText('42,50 RON');
  await expect(modal.locator('[data-wwid="donation-leaderboard-row"]')).toHaveCount(1);
  await expect(modal.locator('[data-wwid="donation-open-intent"]')).toBeVisible();
});

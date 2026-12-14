import {expect, test} from "../helpers/fixture";
import {utilsPubli} from "../helpers/utilsPubli";
import {Page} from "playwright-core";

const openAutoHideSettings = async (page: Page): Promise<void> => {
  await (await page.$('[data-wwid="menu-button"]')).click();
  await (await page.$('[data-wwid="settings-button"]')).click();
  if (!(await page.$('[data-wwcriteria="onlyTrips"]'))) {
    await (await page.$('[data-wwid="auto-hiding"]')).click();
  }
};

test('Should automatically hide for multiple criteria and show both reasons.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await openAutoHideSettings(page);
  await (await page.$('[data-wwcriteria="onlyTrips"]')).click();
  await (await page.$('[data-wwcriteria="party"]')).click();
  await page.locator('[data-wwid="close"]').click();

  let ad = await utilsPubli.findFirstAdWithPhone(page);
  ad = await utilsPubli.mockAdContent(page, ad, 'Numai depalsari', 'Fac party');
  await utilsPubli.assertAdHidden(ad, {hidden: true});

  const reason = await (await ad.$('[data-wwid="hide-reason"]')).innerText();
  expect(reason).toContain('numai deplasări');
  expect(reason).toContain('face party');
});

test('Should enable all auto-hide settings and persist them to storage.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await openAutoHideSettings(page);

  const criteriaKeys = [
    'maxAge',
    'minHeight',
    'maxHeight',
    'maxWeight',
    'mature',
    'trans',
    'botox',
    'onlyTrips',
    'showWeb',
    'btsRisc',
    'party',
  ];

  for (const criteria of criteriaKeys) {
    await (await page.$(`[data-wwcriteria="${criteria}"]`)).click();
  }

  await page.locator('[data-wwid="close"]').click();

  expect(await page.evaluate(() => localStorage.getItem('ww:auto-hide'))).toBe('true');
  const storedCriteria = await page.evaluate(() => {
    return JSON.parse(localStorage.getItem('ww:auto-hide:criteria') || '{}');
  });

  for (const criteria of criteriaKeys) {
    expect(storedCriteria[criteria], criteria).toBe(true);
  }
});

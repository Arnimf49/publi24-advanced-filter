import {expect, test} from "../helpers/fixture";
import {utilsPubli} from "../helpers/utilsPubli";
import {cdpRoute} from "../helpers/cdpRoute";

test('Should display throttling message and hide loader', async ({ page, context }) => {
  await utilsPubli.open(context, page, {loadStorage: false});
  await page.evaluate(() => localStorage.setItem('_pw_allow_runtime_throttle_errors', 'true'));

  const ad = await utilsPubli.findFirstAdWithPhone(page);
  const adId = await ad.getAttribute('data-articleid');
  const url = await (await ad.$('[class="article-title"] a')).getAttribute('href');

  const test = async (code: number, expected: string | null) => {
    await page.route(url, async route => {
      await route.fulfill({
        status: code,
        body: JSON.stringify({code, message: 'Rate limited'}),
        contentType: 'application/json'
      });
    });

    await page.evaluate((id) => {
      window.localStorage.removeItem(`ww2:${id}`);
    }, adId);

    await utilsPubli.throttleReload(page);

    const errorLocator = page.locator(`[data-articleid="${adId}"] [data-wwid="error"]`);
    if (expected) {
      await expect(errorLocator).toContainText(expected);
    } else {
      await expect(errorLocator).toContainText(`${code}`);
      await expect(errorLocator).not.toContainText('publi24 a limitat cererile');
    }
    await expect(page.locator(`[data-articleid="${adId}"] [data-wwid="loader"]`)).not.toBeVisible();
  }

  await test(403, 'Eroare analiză anunț: publi24 a limitat cererile, așteaptă un pic și reincarcă pagina (403)');
  await test(429, 'Eroare analiză anunț: publi24 a limitat cererile, așteaptă un pic și reincarcă pagina (429)');
  await test(503, null);
});

test('Should display throttling message for phone image fetch errors.', async ({ page, context }) => {
  await utilsPubli.open(context, page, {loadStorage: false});
  await page.evaluate(() => localStorage.setItem('_pw_allow_runtime_throttle_errors', 'true'));

  const ad = await utilsPubli.findFirstAdWithPhone(page);
  const adId = await ad.getAttribute('data-articleid');
  const adUrl = await ad.$eval('.article-title a', (el: HTMLAnchorElement) => el.href);

  await cdpRoute.modifyBody(page, adUrl, ($) => {
    $('body').append('<input id="EncryptedPhone" type="hidden" value="test-encrypted-phone">');
  });
  await cdpRoute.respondWithStatus(page, 'https://www.publi24.ro/DetailAd/PhoneNumberImages?Length=8', 403, {
    body: '',
    contentType: 'text/plain',
  });

  await utilsPubli.forceAdNewAnalyze(page, adId);
  await utilsPubli.throttleReload(page);

  await expect(page.locator(`[data-articleid="${adId}"] [data-wwid="error"]`))
    .toContainText('Eroare analiză anunț: publi24 a limitat cererile, așteaptă un pic și reincarcă pagina (403)');
  await expect(page.locator(`[data-articleid="${adId}"] [data-wwid="loader"]`)).not.toBeVisible();
});

test('Should display phone search error when phone search fails', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  const ad = await utilsPubli.findFirstAdWithPhone(page);
  const adId = await ad.getAttribute('data-articleid');

  await page.evaluate(() => {
    window.localStorage.setItem('_pw_throw', 'true');
  });
  await (await ad.$('[data-wwid="investigate"]')).click();

  const errorEl = page.locator(`[data-articleid="${adId}"] [data-wwid="error"]`);
  await expect(errorEl).toContainText('Eroare căutare rezultate telefon: Testing error.');
  await expect(errorEl).toContainText('(Object.throwInTestingIfConfigured');
  await expect(errorEl).toContainText('dist/publi24/index.js:');
});

test('Should display image search error when image search fails', async ({ page, context }) => {
  await utilsPubli.open(context, page, {loadStorage: false});

  const ad = await utilsPubli.findFirstAdWithPhone(page);

  await page.evaluate(() => {
    window.localStorage.setItem('_pw_throw', 'true');
  });
  const adId = await ad.getAttribute('data-articleid');

  const imageSearchButton = await ad.waitForSelector('[data-wwid="investigate_img"]');
  await imageSearchButton.scrollIntoViewIfNeeded();
  await imageSearchButton.click();
  await expect(page.locator(`[data-articleid="${adId}"] [data-wwid="error"]`)).toContainText('Eroare la cautare rezultate imagine: Testing error.', {timeout: 20000});
});

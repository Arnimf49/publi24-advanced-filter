import {expect, test} from "../helpers/fixture";
import {ElementHandle} from "playwright-core";
import {utilsPubli} from "../helpers/utilsPubli";

test('Should show inspector-escorte favicon on duplicate button when integration enabled', async ({ page, context }) => {
  await utilsPubli.open(context, page, {inspectorEscorte: true});

  const ad = await utilsPubli.findAdWithDuplicates(page);

  await ad.waitForSelector('[data-wwid="duplicates-container"] img[src*="inspector-escorte"]');
});

test('Should show source banner in duplicates modal when integration enabled', async ({ page, context }) => {
  await utilsPubli.open(context, page, {inspectorEscorte: true});

  const ad: ElementHandle = await utilsPubli.findAdWithDuplicates(page);
  await (await ad.$('[data-wwid="duplicates"]')).click();

  await page.waitForSelector('[data-wwid="ads-modal"]');
  await expect(page.locator('[data-wwid="source-banner"]')).toBeVisible();
  await expect(page.locator('[data-wwid="source-banner"]')).toContainText('inspector-escorte.com');
});

test('Should show source banner in phone search modal when integration enabled', async ({ page, context }) => {
  await utilsPubli.open(context, page, {inspectorEscorte: true});

  const firstAd = await utilsPubli.findFirstAdWithPhone(page);
  const phone = await (await firstAd.$('[data-wwid="phone-number"]')).innerText();

  await page.locator('[data-wwid="menu-button"]').click();
  await page.locator('[data-wwid="phone-search-button"]').click();
  await page.waitForSelector('[data-wwid="ads-modal"]');

  await page.locator('[data-wwid="phone-input"]').type(phone);
  await page.waitForTimeout(2000);

  await expect(page.locator('[data-wwid="source-banner"]')).toBeVisible();
});

test('Should paginate inspector escorte ads correctly.', async ({ page, context }) => {
  await utilsPubli.open(context, page, {inspectorEscorte: true});

  const ad: ElementHandle = await utilsPubli.findAdWithDuplicates(page);
  const phone = await (await ad.$('[data-wwid="phone-number"]')).innerText();
  const adUrl = await (await ad.$('.article-title a')).evaluate((el: HTMLAnchorElement) => el.href);
  const adId = (await ad.getAttribute('data-articleid'))!;

  const noDupAd = await utilsPubli.findAdWithoutDuplicates(page);
  const noDupUrl = await (await noDupAd.$('.article-title a')).evaluate((el: HTMLAnchorElement) => el.href);
  const noDupId = (await noDupAd.getAttribute('data-articleid'))!;

  const inspectorAdIds = new Set([adId, noDupId].map((id) => id.toUpperCase()));
  const localPhoneAds = await utilsPubli.getPhoneAds(page, phone);
  await utilsPubli.setPhoneStorageProp(
    page,
    phone,
    'ads',
    localPhoneAds.filter((localAd) => inspectorAdIds.has(localAd.split('|')[0].toUpperCase())),
  );

  await context.route('https://api.inspector-escorte.com/v1/ads*', (route) => {
    const url = route.request().url();
    if (url.includes('phone=test')) {
      return route.fulfill({ status: 200, body: JSON.stringify({data: []}), contentType: 'application/json' });
    }

    const requestPhone = new URL(url).searchParams.get('phone') || '';
    if (requestPhone === phone) {
      const ads = Array.from({length: 20}, (_, i) => ({
        id: `ie-${i}`,
        title: `Ad ${i}`,
        description: 'desc',
        phone: requestPhone,
        views: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        geolocation: '',
        images: [],
        urls: {'inspector-escorte': `https://inspector-escorte.com/ad/${i}`, publi24: i < 15 ? adUrl : noDupUrl},
      }));
      return route.fulfill({ status: 200, body: JSON.stringify({data: ads}), contentType: 'application/json' });
    }

    return route.fulfill({ status: 200, body: JSON.stringify({data: []}), contentType: 'application/json' });
  });

  await utilsPubli.goto(page, adUrl);
  await page.waitForTimeout(1500);

  await page.locator('[data-wwid="duplicates"]').click();
  await page.waitForTimeout(200);

  const modal = page.locator('[data-wwid="ads-modal"]');
  await expect(modal).toBeVisible();

  const sourceBanner = modal.locator('[data-wwid="source-banner"]');
  await expect(sourceBanner).toBeVisible();
  await expect(sourceBanner).toContainText('Sursă: inspector-escorte.com');
  await expect(sourceBanner.locator('a')).toHaveAttribute('href', `https://inspector-escorte.com/phone/${phone}`);

  await expect(modal.locator('[data-articleid]')).toHaveCount(10, { timeout: 60000 });
  const replicaAd = modal.locator('[data-ww-replica-ad]').first();
  await expect(replicaAd).toHaveAttribute('data-ww-seen-time', /^\d+$/);
  const replicaId = (await replicaAd.getAttribute('data-articleid'))!;
  const replicaTimestamp = Number(await replicaAd.getAttribute('data-ww-seen-time'));
  expect((await utilsPubli.getAdStorageData(page, replicaId)).lastSeen).toBe(replicaTimestamp);

  const loadMoreButton = modal.locator('[data-wwid="load-more"]');
  await expect(loadMoreButton).toBeVisible();
  await expect(loadMoreButton).toHaveText('încarcă mai multe (+10)');
  await expect(modal.locator('[data-wwid="count"]')).toHaveText('20');

  await modal.evaluate((el: HTMLElement) => { el.scrollTop = el.scrollHeight; });
  await expect(modal.locator('[data-wwid="results-count"]')).toBeVisible();

  await Promise.all([
    expect(loadMoreButton).toHaveText('Se încarcă...'),
    expect(loadMoreButton).toBeDisabled(),
    loadMoreButton.click(),
  ]);

  await expect(loadMoreButton).not.toBeVisible({ timeout: 60000 });

  await expect(modal.locator('[data-articleid]').nth(14)).toBeVisible();

  await expect(modal.locator('[data-articleid]')).toHaveCount(20);
  await expect(modal.locator('[data-wwid="count"]')).toHaveText('20');
});

test('Should show error display when inspector-escorte ad fails to load', async ({ page, context }) => {
  const inspectorAdUrl = 'https://www.publi24.ro/anunturi/matrimoniale/escorte/anunt/-/inspector-escorte-test-ad.html';
  const failedAdUrl = inspectorAdUrl.replace('/-/', '/titlu-sters/');

  await context.route('https://api.inspector-escorte.com/v1/ads*', (route) => {
    const requestUrl = new URL(route.request().url());

    if (requestUrl.searchParams.get('phone') === 'test') {
      return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({data: []})});
    }

    const now = new Date().toISOString();

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{
          id: 'inspector-match',
          title: 'Inspector match',
          description: 'desc',
          phone: requestUrl.searchParams.get('phone') ?? '',
          views: 0,
          created_at: now,
          updated_at: now,
          geolocation: '',
          images: [],
          urls: {'inspector-escorte': 'https://inspector-escorte.com/ad/match', publi24: inspectorAdUrl},
        }],
      }),
    });
  });

  await context.route(failedAdUrl, (route) => {
    return route.fulfill({ status: 500, body: 'Internal Server Error', contentType: 'text/plain' });
  });

  await utilsPubli.open(context, page, {inspectorEscorte: true});

  const ad = await utilsPubli.findAdWithDuplicates(page);
  await (await ad.$('[data-wwid="duplicates"]')).click();

  const modal = page.locator('[data-wwid="ads-modal"]');
  await expect(modal).toBeVisible();
  await expect(modal.locator('[data-articleid]').first()).toBeVisible({ timeout: 60000 });

  const errorDisplay = modal.locator('[data-wwid="load-error"]').filter({hasText: failedAdUrl});
  await modal.locator('[data-wwid="load-errors-toggle"]').click();
  await expect(errorDisplay).toBeVisible();
  await expect(errorDisplay).toContainText('Eroare la încărcarea anunțului de la inspector-escorte');
  await expect(errorDisplay).toContainText(failedAdUrl);
});

test('Should merge unique local duplicates into inspector escorte results', async ({ page, context }) => {
  await utilsPubli.open(context, page, {inspectorEscorte: true});

  const ad: ElementHandle = await utilsPubli.findAdWithDuplicates(page);
  const adId = (await ad.getAttribute('data-articleid'))!;
  const phone = await (await ad.$('[data-wwid="phone-number"]')).innerText();
  const adUrl = await (await ad.$('.article-title a')).evaluate((el: HTMLAnchorElement) => el.href);
  const localOnlyAd = await utilsPubli.findAdWithoutDuplicates(page);
  const localOnlyAdId = (await localOnlyAd.getAttribute('data-articleid'))!;
  const localOnlyAdUrl = await (await localOnlyAd.$('.article-title a')).evaluate((el: HTMLAnchorElement) => el.href);

  // Use only ads that are available on the current listing so the expected
  // count does not depend on stale phone ads that may fail to load.
  const localEntries = [`${adId}|${adUrl}`, `${localOnlyAdId}|${localOnlyAdUrl}`];
  await utilsPubli.setPhoneStorageProp(page, phone, 'ads', localEntries);
  const expectedCount = 2;

  await context.route('https://api.inspector-escorte.com/v1/ads*', (route) => {
    const requestUrl = route.request().url();
    if (requestUrl.includes('phone=test')) {
      return route.fulfill({status: 200, body: JSON.stringify({data: []}), contentType: 'application/json'});
    }

    return route.fulfill({
      status: 200,
      body: JSON.stringify({
        data: [{
          id: 'inspector-match',
          title: 'Inspector match',
          description: 'desc',
          phone,
          views: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          geolocation: '',
          images: [],
          urls: {'inspector-escorte': 'https://inspector-escorte.com/ad/match', publi24: adUrl},
        }],
      }),
      contentType: 'application/json',
    });
  });

  await utilsPubli.goto(page, adUrl);

  const adAfterReload = page.locator(`[data-articleid="${adId}"]`);
  await adAfterReload.locator('[data-wwid="duplicates-container"] img[src*="inspector-escorte"]').waitFor();
  await expect(adAfterReload.locator('[data-wwid="duplicates-count"]')).toHaveText(String(expectedCount));
  await adAfterReload.locator('[data-wwid="duplicates"]').click();

  const modal = page.locator('[data-wwid="ads-modal"]');
  await expect(modal).toBeVisible();
  await expect(modal.locator('[data-articleid]')).toHaveCount(expectedCount);
  await expect(modal.locator('[data-wwid="load-more"]')).not.toBeVisible();

  await expect(modal.locator('[data-wwid="count"]')).toHaveText(String(expectedCount));
  await expect(modal.locator(`[data-articleid="${adId}"]`)).toHaveCount(1);
  await expect(modal.locator(`[data-articleid="${localOnlyAdId}"]`)).toHaveCount(1);
});

test('Should keep and highlight the stored phone when inspector returns an ad under another phone', async ({ page, context }) => {
  const queriedPhone = '0712345678';
  let targetAdId = '';
  let targetAdUrl = '';
  let storagePhone = '';

  await context.route('https://api.inspector-escorte.com/v1/ads*', (route) => {
    const requestPhone = new URL(route.request().url()).searchParams.get('phone') || '';

    if (requestPhone !== queriedPhone || !targetAdUrl) {
      return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({data: []})});
    }

    const now = new Date().toISOString();

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{
          id: 'inspector-mismatched-phone',
          title: 'Inspector mismatched phone',
          description: 'desc',
          phone: queriedPhone,
          views: 0,
          created_at: now,
          updated_at: now,
          geolocation: '',
          images: [],
          urls: {'inspector-escorte': 'https://inspector-escorte.com/ad/mismatched-phone', publi24: targetAdUrl},
        }],
      }),
    });
  });

  await utilsPubli.open(context, page, {inspectorEscorte: true});

  const firstAd = await utilsPubli.findFirstAdWithPhone(page);
  storagePhone = await (await firstAd.$('[data-wwid="phone-number"]'))!.innerText();
  targetAdId = (await firstAd.getAttribute('data-articleid'))!;
  targetAdUrl = await (await firstAd.$('.article-title a'))!.evaluate((el: HTMLAnchorElement) => el.href);

  await page.locator('[data-wwid="menu-button"]').click();
  await page.locator('[data-wwid="phone-search-button"]').click();
  await page.waitForSelector('[data-wwid="ads-modal"]');

  await page.locator('[data-wwid="phone-input"]').type(queriedPhone);

  const modal = page.locator('[data-wwid="ads-modal"]');
  const targetAd = modal.locator(`[data-articleid="${targetAdId}"]`);
  await expect(targetAd).toBeVisible({timeout: 60000});

  const displayedPhone = targetAd.locator('[data-wwid="phone-number"]');
  await expect(displayedPhone).toHaveText(storagePhone);
  await expect(displayedPhone).toHaveClass(/phoneMismatch/);
  await expect(displayedPhone).not.toHaveText(queriedPhone);

  await expect.poll(async () => (await utilsPubli.getAdStorageData(page, targetAdId)).phone).toBe(storagePhone);
});

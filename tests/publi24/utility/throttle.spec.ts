import {test} from "../../helpers/fixture";
import {utilsPubli} from "../../helpers/utilsPubli";
import {Page} from "playwright-core";

const TEST_TIMEOUT_MS = 4 * 60 * 1000;
const LOOP_MARGIN_MS = 30 * 1000;
const THROTTLE_ERROR_PATTERN = /(?:\b403\b|forbidden|too many requests|\b429\b|throttl|rate.?limit|prea multe|limitat)/i;

async function getTotalPages(page: Page): Promise<number> {
  const items = await page.$$('.pagination li');
  if (items.length < 2) {
    return 1;
  }

  const text = await items[items.length - 2].textContent();
  const parsed = parseInt(text?.trim() ?? '', 10);
  return isNaN(parsed) ? 1 : parsed;
}

function getListingUrls(page: Page) {
  const listingUrl = new URL(page.url());
  listingUrl.search = '';

  return (pageNumber: number) => {
    const url = new URL(listingUrl.href);
    if (pageNumber > 1) {
      url.searchParams.set('pag', String(pageNumber));
    }
    return url.href;
  };
}

async function assertNoThrottleErrors(page: Page, label: string): Promise<void> {
  const title = await page.title();
  const bodyStart = await page.evaluate(() => (document.body?.innerText || '').slice(0, 1000));

  if (/just a moment|attention required|access denied|checking your browser|verify you are human/i.test(`${title}\n${bodyStart}`)) {
    throw new Error(`Cloudflare challenge detected on ${label}: ${title}`);
  }

  const errors = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-wwid="error"], [data-wwid="load-error"]'))
      .map(element => (element.textContent || '').trim())
  );
  const throttleError = errors.find(error => THROTTLE_ERROR_PATTERN.test(error));

  if (throttleError) {
    throw new Error(`Throttling error detected on ${label}: ${throttleError}`);
  }
}

async function focusFirstLoadingAd(page: Page): Promise<void> {
  if (page.isClosed()) {
    return;
  }

  const loadingAd = page.locator('[data-articleid]:has([data-wwid="loader"])').first();
  if (await loadingAd.count() === 0) {
    return;
  }

  try {
    await loadingAd.scrollIntoViewIfNeeded({timeout: 2000});
  } catch (error) {
    if (!page.isClosed()) {
      throw error;
    }
  }
}

async function waitWithFocusOnLoader(page: Page, ms: number): Promise<void> {
  const endAt = Date.now() + ms;

  while (Date.now() < endAt) {
    await focusFirstLoadingAd(page);
    await page.waitForTimeout(Math.min(1000, endAt - Date.now()));
  }
}

async function waitForAdAnalysisFocused(page: Page, id: string, timeout: number = 120000): Promise<void> {
  const endAt = Date.now() + timeout;

  while (Date.now() < endAt) {
    await focusFirstLoadingAd(page);
    const analyzed = await page.evaluate((innerId) => {
      const rawData = window.localStorage.getItem(`ww2:${innerId.toUpperCase()}`);
      if (!rawData) {
        return false;
      }

      try {
        return typeof JSON.parse(rawData).analyzedAt === 'number';
      } catch (error) {
        console.error('Failed to parse ad data while waiting for analysis:', error);
        return false;
      }
    }, id);

    if (analyzed) {
      return;
    }

    await page.waitForTimeout(500);
  }

  throw new Error(`Timed out waiting for analysis of ad ${id}`);
}

async function waitForAllAdsAnalysisFocused(page: Page, timeout: number = 120000): Promise<void> {
  const endAt = Date.now() + timeout;

  while (Date.now() < endAt) {
    await focusFirstLoadingAd(page);
    const allAnalyzed = await page.evaluate(() => {
      const ids = Array.from(document.querySelectorAll('[data-articleid]'))
        .map(element => element.getAttribute('data-articleid'))
        .filter((id): id is string => !!id);

      return ids.every(id => {
        const rawData = window.localStorage.getItem(`ww2:${id.toUpperCase()}`);
        if (!rawData) {
          return false;
        }

        try {
          return typeof JSON.parse(rawData).analyzedAt === 'number';
        } catch (error) {
          console.error('Failed to parse ad data while waiting for analysis:', error);
          return false;
        }
      });
    });

    if (allAnalyzed) {
      return;
    }

    await page.waitForTimeout(500);
  }

  throw new Error('Timed out waiting for all ads on page to be analyzed');
}

async function waitForLocatorVisibleFocused(page: Page, locator: ReturnType<Page['locator']>, timeout: number): Promise<void> {
  const endAt = Date.now() + timeout;

  while (Date.now() < endAt) {
    await focusFirstLoadingAd(page);
    if (await locator.isVisible()) {
      return;
    }
    await page.waitForTimeout(500);
  }

  throw new Error('Timed out waiting for locator to become visible');
}

test.skip('Should browse listing pages every 10 seconds without throttling errors.', async ({page, context}, testInfo) => {
  testInfo.setTimeout(TEST_TIMEOUT_MS);

  await utilsPubli.open(context, page, {loadStorage: false, clearStorage: true});
  await page.locator('[data-articleid]').first().waitFor({state: 'attached', timeout: 15000});

  const getPageUrl = getListingUrls(page);
  const totalPages = await getTotalPages(page);
  const deadline = Date.now() + TEST_TIMEOUT_MS - LOOP_MARGIN_MS;
  let pageNumber = 1;
  let pagesVisited = 0;

  while (Date.now() + 10000 < deadline) {
    await waitWithFocusOnLoader(page, 10000);
    await assertNoThrottleErrors(page, `listing page ${pageNumber}`);
    pagesVisited++;

    if (Date.now() + 15000 >= deadline) {
      break;
    }

    pageNumber = pageNumber >= totalPages ? 1 : pageNumber + 1;
    await page.goto(getPageUrl(pageNumber));
    await assertNoThrottleErrors(page, `navigation to listing page ${pageNumber}`);
  }

  console.log(`[throttle-1] visited ${pagesVisited} pages`);
});

test.skip('Should parse all ads and duplicate modals on pages without throttling errors.', async ({page, context}, testInfo) => {
  testInfo.setTimeout(TEST_TIMEOUT_MS);

  await utilsPubli.open(context, page, {
    loadStorage: false,
    clearStorage: true,
    inspectorEscorte: true,
  });
  await page.locator('[data-articleid]').first().waitFor({state: 'attached', timeout: 15000});

  const getPageUrl = getListingUrls(page);
  const totalPages = await getTotalPages(page);
  const deadline = Date.now() + TEST_TIMEOUT_MS - LOOP_MARGIN_MS;
  let pageNumber = 1;
  let pagesVisited = 0;
  let parsedAds = 0;
  let openedModals = 0;

  while (Date.now() < deadline) {
    const ads = await page.$$('[data-articleid]');

    for (const ad of ads) {
      if (Date.now() >= deadline) {
        break;
      }

      const id = await ad.getAttribute('data-articleid');
      if (!id) {
        continue;
      }

      await waitForAdAnalysisFocused(page, id, 120000);
      await assertNoThrottleErrors(page, `listing page ${pageNumber} ad ${id}`);
      parsedAds++;

      const duplicatesButton = await ad.$('[data-wwid="duplicates"]');
      if (!duplicatesButton || !await duplicatesButton.isVisible()) {
        continue;
      }

      await ad.scrollIntoViewIfNeeded();
      await duplicatesButton.click();

      const modal = page.locator('[data-wwid="ads-modal"]');
      await modal.waitFor({state: 'visible', timeout: 30000});
      await modal.locator('[data-wwid="results-count"] [data-wwid="count"]').waitFor({state: 'visible', timeout: 60000});
      await assertNoThrottleErrors(page, `ads modal for ad ${id}`);
      openedModals++;

      await modal.evaluate(element => {
        element.scrollTop = element.scrollHeight;
      });
      await page.waitForTimeout(4000);
      await assertNoThrottleErrors(page, `ads modal after scroll for ad ${id}`);

      await modal.locator('[data-wwid="close"]').click();
      await modal.waitFor({state: 'detached', timeout: 15000});
    }

    pagesVisited++;
    await assertNoThrottleErrors(page, `listing page ${pageNumber} after parsing all ads`);

    if (Date.now() >= deadline) {
      break;
    }

    pageNumber = pageNumber >= totalPages ? 1 : pageNumber + 1;
    await page.goto(getPageUrl(pageNumber));
    await page.locator('[data-articleid]').first().waitFor({state: 'attached', timeout: 15000});
  }

  console.log(`[throttle-2] visited ${pagesVisited} pages, parsed ${parsedAds} ads, opened ${openedModals} modals`);
});

test.skip('Should load 40 favorites immediately on page 5 without throttling errors.', async ({page, context}, testInfo) => {
  testInfo.setTimeout(TEST_TIMEOUT_MS);

  await utilsPubli.open(context, page, {loadStorage: true});
  await page.locator('[data-articleid]').first().waitFor({state: 'attached', timeout: 15000});

  const getPageUrl = getListingUrls(page);
  const favorites = new Set<string>();
  let collectorPage = 1;

  while (favorites.size < 40) {
    if (collectorPage > 1) {
      await page.goto(getPageUrl(collectorPage));
      await page.locator('[data-articleid]').first().waitFor({state: 'attached', timeout: 15000});
    }

    await waitForAllAdsAnalysisFocused(page);
    const adIds: string[] = await page.$$eval('[data-articleid]', elements =>
      elements
        .map(element => element.getAttribute('data-articleid'))
        .filter((id): id is string => !!id)
    );
    const pagePhones: string[] = await page.evaluate((ids) => {
      const phones: string[] = [];

      for (const id of ids) {
        try {
          const adData = JSON.parse(localStorage.getItem(`ww2:${id.toUpperCase()}`) || '{}');
          if (!adData.phone) {
            continue;
          }

          const phoneData = JSON.parse(localStorage.getItem(`ww2:phone:${adData.phone}`) || '{}');
          if ((phoneData.ads || []).length > 0) {
            phones.push(adData.phone);
          }
        } catch (error) {
          console.error('Failed to parse ad/phone storage:', error);
        }
      }

      return phones;
    }, adIds);

    for (const phone of pagePhones) {
      if (favorites.size >= 40) {
        break;
      }
      favorites.add(phone);
    }

    collectorPage++;
  }

  const favoritePhones = [...favorites];
  await page.evaluate((phones) => {
    localStorage.setItem('ww:favs', JSON.stringify(phones));
  }, favoritePhones);

  await page.goto('about:blank');
  await page.waitForTimeout(10000);
  await page.goto(getPageUrl(5));

  await page.locator('[data-wwid="favs-button"]').click();
  const modal = page.locator('[data-wwid="favorites-modal"]');
  await waitForLocatorVisibleFocused(page, modal, 180000);
  await assertNoThrottleErrors(page, 'favorites modal');

  const activeText = await modal.locator('[data-wwid="toggle-active"]').innerText();
  const activeMatch = activeText.match(/\((\d+)\)/);
  const activeCount = activeMatch ? parseInt(activeMatch[1], 10) : 0;

  if (activeCount !== 40) {
    const inactiveText = await modal.locator('[data-wwid="toggle-inactive"]').innerText();
    throw new Error(`Expected 40 active favorites, got ${activeText}; inactive: ${inactiveText}`);
  }

  console.log(`[throttle-3] favorites modal loaded ${activeCount} active favorites`);
});

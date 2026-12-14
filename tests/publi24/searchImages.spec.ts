import {expect, test} from "../helpers/fixture";
import {utilsPubli} from "../helpers/utilsPubli";
import {utilsGoogle} from "../helpers/utilsGoogle";
import {ElementHandle, Page} from "playwright-core";
import {utils} from "../helpers/utils";
import {cdpRoute} from "../helpers/cdpRoute";

const GOOGLE_GOTO_ACTIVE = true;

test('Should search for images and show relevant results.', async ({ page, context }, testInfo) => {
  testInfo.setTimeout(60000 * 6);

  await utilsPubli.open(context, page);

  let caseChecks: Record<string, ((ad: ElementHandle) => Promise<boolean>)> = {
    'no relevant results': async (ad) => {
      const innerText = await (await ad.$('[data-wwid="image-results"]')).innerText();
      return innerText === 'nu au fost găsite linkuri relevante';
    },
    'some results': async (ad) => {
      const links = await ad.$$('[data-wwid="image-results"] a[target="_blank"][href]');

      if (!links.length) {
        return false;
      }

      let domain = null, domainIndex = 0;
      for (let link of links) {
        const href = await link.getAttribute('href');
        const text = await link.innerText();
        const linkUrl = new URL(href);
        const extractedDomain = linkUrl.hostname.replace(/^www\./, '');

        if (GOOGLE_GOTO_ACTIVE) {
          const isGoogleResult = extractedDomain === 'google.com';
          const isResolvedPubli24 = extractedDomain === 'publi24.ro';
          expect(isGoogleResult || isResolvedPubli24).toBe(true);

          if (text.startsWith('#')) {
            domainIndex++;
            expect(text).toMatch(new RegExp(`^#${domainIndex}(\\s|$)`));
          } else {
            domainIndex = 1;
            expect(text).not.toContain('google.com');
          }

          continue;
        }

        if (domain !== extractedDomain) {
          domain = extractedDomain;
          domainIndex = 1;
        } else {
          domainIndex++;
        }

        if (domainIndex === 1) {
          expect(text).toContain(domain);
        } else {
          expect(text).toEqual(`#${domainIndex}`);
        }
      }

      return true;
    },
    'active ad from other location': async (ad) => {
      const warning = await ad.$('[data-wwid="images-warning"]');

      if (warning == null) {
        return false;
      }

      expect(await warning.innerText()).toEqual('Anunțuri active găsite în alte locații !');
      return true;
    },
    'safe links': async (ad) => {
      const links = await ad.$$('[data-wwid="image-results"] a[target="_blank"][href]');
      for (let link of links) {
        const className = await link.getAttribute('class');
        if (className.includes('linkSafe')) {
          return true;
        }
      }
      return false;
    },
    'unsafe links': async (ad) => {
      const links = await ad.$$('[data-wwid="image-results"] a[target="_blank"][href]');
      for (let link of links) {
        const className = await link.getAttribute('class');
        if (className.includes('linkUnsafe')) {
          return true;
        }
      }
      return false;
    },
  }

  let atAd =  0;
  let pages = 0;

  while (Object.keys(caseChecks).length) {
    const articles = await page.$$('[data-articleid]');
    const ad =  articles[atAd];

    if (!ad) {
      if (pages === 1) {
        break;
      }

      await ((await page.$$('.pagination .arrow'))[1]).click();
      await page.waitForTimeout(3000);
      atAd =  0;
      ++pages;
      continue;
    }

    ++atAd;

    if (
      !await ad.$('[class="article-img-count"]') ||
      +(await (await ad.$('[class="article-img-count"]')).innerText()) > 3
    ) {
      continue;
    }

    const adId = await ad.getAttribute('data-articleid')

    const articleImageSearchButton = await ad.$('[data-wwid="investigate_img"]');
    await articleImageSearchButton.isVisible();
    await utilsGoogle.resolveLensPages(articleImageSearchButton, context, page);

    await utils.waitForInnerTextNot(
      page,
      `[data-articleid="${adId}"] [data-wwid="image-results"]`,
      'nerulat',
      4000,
    );
    // Wait for images post-processing.
    await page.waitForTimeout(500);
    await page.waitForFunction(
      parent => !parent.querySelector('[data-wwid="inline-loader"]'),
      ad,
      {timeout: 20000}
    );

    const cases = Object.entries(caseChecks);
    for (let [name, check] of cases) {
      if (await check(ad)) {
        delete caseChecks[name];
      }
    }

    await page.waitForTimeout(process.env.CI == 'true' ? 10000 : 4000);
  }

  expect(Object.keys(caseChecks).length, `Cases not met: ${Object.keys(caseChecks).join(', ')}`).toEqual(0)
});

test('Should be able to search images on ads without phone.', async ({ page, context }, test) => {
  test.setTimeout(70000);
  await utilsPubli.open(context, page, {loadStorage: false});

  // The listing registers ads progressively; make sure the third one exists.
  await expect(page.locator('[data-articleid]').nth(2)).toBeAttached({timeout: 15000});

  const articles = await page.$$('[data-articleid]');
  const ad =  articles[2];
  const id = await ad.getAttribute('data-articleid');
  const url = await(await ad.$('[class="article-title"] a')).getAttribute('href');

  await cdpRoute.modifyBody(page, url, ($) => {
    $('[id="EncryptedPhone"]').remove()
  });

  await page.waitForResponse(response => response.url() === url);
  await page.waitForTimeout(100);

  await (await ad.waitForSelector(`[data-wwid="no-phone-message"]`)).isVisible();
  expect(await ad.$(`[data-wwid="search-results"]`)).toBeNull();

  await utilsGoogle.resolveLensPages(await ad.$('[data-wwid="investigate_img"]'), context, page);

  await utils.waitForInnerTextNot(
    page,
    `[data-articleid="${id}"] [data-wwid="image-results"]`,
    'nerulat',
    5000,
  );
});

test('Should show "date șterse, caută din nou" when image search results are cleared but analysis time exists', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  const firstAd = await utilsPubli.findFirstAdWithPhone(page);
  const adId = await firstAd.getAttribute('data-articleid');

  await page.evaluate((id) => {
    localStorage.setItem(`ww2:${id}`, JSON.stringify({
      imagesTime: Date.now() - 60000,
      lastSeen: Date.now() - 60000,
      phone: '0123456789'
    }));
  }, adId);

  await utilsPubli.throttleReload(page);
  await page.waitForTimeout(500);

  const adAfterReload = await page.$(`[data-articleid="${adId}"]`);
  const imageResultsContainer = await adAfterReload.$('[data-wwid="image-results"]');
  const messageText = await imageResultsContainer.innerText();

  expect(messageText.trim()).toEqual('date șterse, caută din nou');

  const messageElement = await imageResultsContainer.$('p');
  const className = await messageElement.getAttribute('class');
  expect(className).toContain('missingResults');
});

test('Should keep image search errors after post-search analysis resolves results', async ({ page, context }, testInfo) => {
  testInfo.setTimeout(60000);

  await utilsPubli.open(context, page, {loadStorage: false});

  const ad = await utilsPubli.findFirstAdWithImageSearch(page);
  const adId = await ad.getAttribute('data-articleid');

  // Resolve the publi24 /goto result deterministically instead of hitting the network.
  await utilsPubli.mockServiceWorkerFetchRedirects(context, [
    {urlPrefix: 'https://www.google.com/goto/', finalUrl: 'https://example.com/resolved-image-result'},
  ]);

  // Close the Lens tabs right away so the real parser never writes results.
  context.on('page', (openedPage) => {
    openedPage.close().catch((error) => console.debug('Lens tab was already closed.', error));
  });

  await (await ad.waitForSelector('[data-wwid="investigate_img"]')).click();
  await page.waitForTimeout(1000);

  // Replace whatever the (closed) Lens tabs would have produced: two failures and one
  // successful publi24 /goto result. Clearing the search count lets post-search analysis run.
  const background = context.serviceWorkers()[0];
  await background.evaluate(async ({id}) => {
    await chrome.storage.local.set({
      [`ww:image_results:${id}`]: [
        {type: 'err'},
        {type: 'err'},
        ['publi24', '/goto/publi24.ro/anunt/test-image-search-ad/abc123.html'],
      ],
      'ww:img_search_started_for': null,
    });
  }, {id: adId});

  await page.waitForFunction(
    id => {
      const adElement = document.querySelector(`[data-articleid="${id}"]`);
      return adElement && !adElement.querySelector('[data-wwid="inline-loader"]');
    },
    adId,
    {timeout: 30000},
  );

  const errorMessage = await ad.waitForSelector('[data-wwid="image-search-error"]');
  expect(await errorMessage.innerText()).toEqual('Căutare eșuată pentru 2 poze !');
  expect(await ad.$$('[data-wwid="image-results"] a[target="_blank"][href]')).toHaveLength(1);
});


test('Should analyse and display relevant data on publi24 results', async ({ page, context }, testInfo) => {
  testInfo.setTimeout(120000);

  await utilsPubli.open(context, page);

  const currentAd = await utilsPubli.findFirstAdWithImageSearch(page);
  const adId = await currentAd.getAttribute('data-articleid');
  const adUrl = await (await currentAd.$('.article-title a')).getAttribute('href');

  expect(adId).toBeTruthy();
  expect(adUrl).toBeTruthy();

  await utilsPubli.goto(page, 'https://www.publi24.ro/anunturi/matrimoniale/escorte/brasov/brasov/');
  await page.waitForSelector('[data-articleid] .article-title a');

  const otherLocationAdUrls = await page.$$eval(
    '[data-articleid] .article-title a',
    links => links.slice(0, 2).map(link => (link as HTMLAnchorElement).href),
  );

  expect(otherLocationAdUrls).toHaveLength(2);

  const listingUrlArad = 'https://www.publi24.ro/anunturi/matrimoniale/escorte/arad/arad/';
  const listingUrlSibiu = 'https://www.publi24.ro/anunturi/matrimoniale/escorte/sibiu/sibiu/';
  const listingUrlAradWithQuery = `${listingUrlArad}?q=test`;
  const missingAdUrl = 'https://www.publi24.ro/anunturi/matrimoniale/escorte/cluj/cluj-napoca/anunt/test-missing-ad/doesnotexist1337.html';

  await utilsPubli.goto(page, adUrl!);
  await page.waitForSelector('[data-wwid="investigate_img"]');
  utilsPubli.clearPopups(page);

  context.on('page', openedPage => {
    openedPage.close().catch(error => console.debug('Image search tab was already closed.', error));
  });

  await (await page.waitForSelector('[data-wwid="investigate_img"]')).click();
  await page.waitForTimeout(1000);

  const background = context.serviceWorkers()[0];

  await background.evaluate(async ({id, imageResults}) => {
    await chrome.storage.local.set({
      [`ww:image_results:${id}`]: imageResults,
      'ww:img_search_started_for': null,
    });
  }, {
    id: adId,
    imageResults: [
      adUrl,
      ...otherLocationAdUrls,
      listingUrlArad,
      listingUrlSibiu,
      listingUrlAradWithQuery,
      missingAdUrl,
    ],
  });

  const resultSelector = `[data-articleid="${adId}"] [data-wwid="image-results"] a[target="_blank"][href]`;

  await expect.poll(async () => {
    const statuses = await background.evaluate(async (id) => {
      const key = `ww:publi24_status:${id}`;
      const data = await chrome.storage.local.get(key);
      return data[key] as Array<{status: string} | null> | undefined;
    }, adId);

    return statuses?.slice(1).every(Boolean) ?? false;
  }, {timeout: 90000}).toBe(true);

  await page.waitForFunction(
    selector => document.querySelectorAll(selector).length >= 5,
    resultSelector,
    {timeout: 90000},
  );
  await page.waitForFunction(
    () => !document.querySelector('[data-wwid="inline-loader"]'),
    undefined,
    {timeout: 30000},
  );

  const links = await page.$$eval(resultSelector, anchors => anchors.map(anchor => ({
    href: (anchor as HTMLAnchorElement).href,
    text: anchor.textContent?.trim() ?? '',
  })));

  expect(links).toHaveLength(5);
  expect(links.some(link => link.href === adUrl)).toBe(false);
  expect(links.filter(link => /Bra[sș]ov/i.test(link.text))).toHaveLength(2);
  expect(links.filter(link => /\barad\b/i.test(link.text))).toHaveLength(1);
  expect(links.some(link => /\bsibiu\b/i.test(link.text))).toBe(true);
  expect(links.some(link => /\sx$/.test(link.text))).toBe(true);
  expect(links.some(link => /\?$/.test(link.text))).toBe(false);
});

test('Should be able to do manual search', async ({ page, context }, testInfo) => {
  testInfo.setTimeout(60000);

  await utilsPubli.open(context, page);

  await page.click('[data-wwid="menu-button"]');
  await page.click('[data-wwid="settings-button"]');
  await page.locator('[data-wwid="manual-image-search-switch"]').click();
  await page.click('[data-wwid="close"]');

  const firstAd = await utilsPubli.findFirstAdWithPhone(page);
  const adId = await firstAd.getAttribute('data-articleid');

  const articleImageSearchButton = await firstAd.$('[data-wwid="investigate_img"]');
  await articleImageSearchButton.isVisible();

  const pages: any[] = [];
  context.on('page', p => pages.push(p));

  await utilsGoogle.resolveLensPages(articleImageSearchButton, context, page, false);

  expect(pages.length).toBeGreaterThan(0);
  const searchPage: Page = pages[0];

  await expect(searchPage.locator('[data-ww-manual-text]')).toContainText('manual');
  await expect(searchPage.locator('[data-ww-search-continue]')).toContainText('Continuă');

  await Promise.all([
    searchPage.waitForEvent('close', { timeout: 5000 }),
    searchPage.locator('[data-ww-search-continue]').click(),
  ])

  await utils.waitForInnerTextNot(
    page,
    `[data-articleid="${adId}"] [data-wwid="image-results"]`,
    'nerulat',
    4000,
  );
});

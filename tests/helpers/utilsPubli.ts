import {BrowserContext} from "@playwright/test";
import fs from "node:fs";
import {expect} from "./fixture";
import {COOKIES_JSON, STORAGE_JSON} from "./utils";
import {solve} from "recaptcha-solver";
import {ElementHandle, Page} from "playwright-core";
import {cdpRoute} from "./cdpRoute";

const debugGooglePopups = true;
let atLoad = 0;

const getThrottleWait = () => process.env.CI === 'true' ? 2000 : 1000;

const popupClearIntervals = new WeakMap<Page, ReturnType<typeof setInterval>>();
const popupClearPages = new WeakSet<Page>();

const stopPopupClearing = (page: Page) => {
  const interval = popupClearIntervals.get(page);
  if (interval) {
    clearInterval(interval);
    popupClearIntervals.delete(page);
  }
};

const reloadForAdAnalysis = async (page: Page, id: string) => {
  await utilsPubli.forceAdNewAnalyze(page, id);

  const analysisStartedAt = Date.now();
  await page.waitForTimeout(2500);
  await utilsPubli.throttleReload(page);

  const newArticle = await utilsPubli.selectAd(page, id);
  await utilsPubli.waitForAdAnalysis(page, id, analysisStartedAt);
  await page.waitForTimeout(500);

  return newArticle;
};

const getDebugPageUrl = (page: Page) => {
  if (page.isClosed()) {
    return '<closed>';
  }

  const url = new URL(page.url());
  return `${url.origin}${url.pathname}`;
};

export const utilsPubli = {
  clearPopups(page: Page) {
    stopPopupClearing(page);

    const interval = setInterval(async () => {
      try {
        const consent = await page.$('[class="qc-cmp2-summary-buttons"] [mode="primary"]');
        if (consent) {
          await consent.click();
        }
        const consent2 = await page.$('[id="didomi-notice-agree-button"]');
        if (consent2) {
          await consent2.click();
        }
        const years = await page.$('.overlay-18 .cta-btn-secondary');
        if (years) {
          await years.click();
        }
        const element = await page.$('.voucher-modal .close-reveal-modal');
        if (await element?.isVisible()) {
          await element?.click();
        }
        const campaign = await page.$('[class="js-campaign-modal-close-button"]');
        if (await campaign?.isVisible()) {
          await campaign.click();
        }
      } catch (e) {
        // noop
      }
    }, 1000);

    popupClearIntervals.set(page, interval);
    if (!popupClearPages.has(page)) {
      popupClearPages.add(page);
      page.once('close', () => {
        stopPopupClearing(page);
        popupClearPages.delete(page);
      });
    }
  },

  async open(
    context: BrowserContext,
    page: Page,
    config: {
      infoShown?: string,
      location?: string,
      page?: number,
      loadStorage?: boolean,
      clearStorage?: boolean,
      inspectorEscorte?: boolean,
    } = {}
  ) {
    const localStorageData = config.loadStorage === undefined || config.loadStorage === true
      ? JSON.parse(fs.readFileSync(STORAGE_JSON, 'utf-8'))
      : null;
    if (fs.existsSync(COOKIES_JSON)) {
      await context.addCookies(JSON.parse(fs.readFileSync(COOKIES_JSON).toString()));
    }
    await context.addInitScript(({config, localStorageData}: any) => {
      if (window.localStorage.getItem('_pw_init') === 'true') {
        return;
      }

      if (localStorageData) {
        for (const [key, value] of Object.entries(localStorageData)) {
          window.localStorage.setItem(key, value as string);
        }
      }

      window.localStorage.setItem('ww:info-shown', config.infoShown || 'true');
      window.localStorage.setItem('ww:manual-image-search-enabled', 'false');
      window.localStorage.setItem('_pw_disable_inspector_escorte_integration', config.inspectorEscorte === true ? 'false' : 'true');
      window.localStorage.setItem('_pw_init', 'true');
    }, {config, localStorageData})

    if (config.clearStorage) {
      await utilsPubli.goto(page, 'https://www.publi24.ro/');
      await page.evaluate(() => localStorage.clear());
    }

    await utilsPubli.goto(page, `https://www.publi24.ro/anunturi/matrimoniale/escorte/${config.location ?? 'cluj/cluj-napoca/'}${config.page ? '/?pag=' + config.page : ''}`);
    await page.waitForTimeout(700);

    utilsPubli.clearPopups(page);
  },

  async throttleNavigation<T>(page: Page, callback: () => Promise<T>): Promise<T> {
    stopPopupClearing(page);

    if (atLoad !== 0 && !process.env.PROXY_SERVERS) {
      await page.goto('about:blank');
      await page.waitForTimeout(getThrottleWait());
    }
    ++atLoad;

    return await callback();
  },

  async goto(page: Page, url: string) {
    let response = await utilsPubli.throttleNavigation(page, () => page.goto(url));

    if (response?.status() === 404) {
      response = await utilsPubli.throttleReload(page);
    }

    expect(response?.status()).toEqual(200);
    utilsPubli.clearPopups(page);
    return response;
  },

  async throttleReload(page: Page) {
    const url = page.url();
    stopPopupClearing(page);

    if (!process.env.PROXY_SERVERS) {
      await page.goto('about:blank');
      await page.waitForTimeout(getThrottleWait());
    }

    let response: Awaited<ReturnType<Page['goto']>> = null;
    for (let attempt = 0; ; attempt++) {
      try {
        response = await page.goto(url);
        break;
      } catch (error) {
        const isAborted = error instanceof Error && error.message.includes('ERR_ABORTED');
        if (!isAborted || attempt >= 1) {
          throw error;
        }
        await page.waitForTimeout(500);
      }
    }

    utilsPubli.clearPopups(page);
    return response;
  },

  async resolveGooglePage(triggerButton: (ElementHandle | (() => Promise<ElementHandle>)), context: BrowserContext, page: Page, close: boolean = true) {
    const attemptGoogleCaptchaSolve = async () => {
      const secondaryPages: Page[] = [];

      context.on('page', page => {
        const pageId = secondaryPages.length + 1;
        secondaryPages.push(page);

        if (debugGooglePopups) {
          console.info(`[google-popup:${pageId}] opened ${getDebugPageUrl(page)}`);
          page.on('framenavigated', frame => {
            if (frame === page.mainFrame()) {
              console.info(`[google-popup:${pageId}] navigated ${getDebugPageUrl(page)}`);
            }
          });
          page.on('close', () => {
            console.info(`[google-popup:${pageId}] closed`);
          });
          page.on('response', response => {
            const url = response.url();
            if (url.includes('/userverify') || url.includes('/payload')) {
              const type = url.includes('/userverify') ? 'userverify' : 'audio';
              console.info(`[google-popup:${pageId}] ${type} response ${response.status()}`);
            }
          });
        }
      });

      await (typeof triggerButton === 'function' ? await triggerButton() : triggerButton).click();
      await page.waitForTimeout(4000);

      for (let altPage of secondaryPages) {
        if (altPage.isClosed()) {
          continue;
        }
        if (altPage.url().startsWith("https://consent.google.com/ml?continue=")) {
          throw new Error('Consent page on google!');
        }
        if (altPage.url().startsWith("https://www.google.com/sorry/index")) {
          if (debugGooglePopups) {
            console.info(`[google-popup:${secondaryPages.indexOf(altPage) + 1}] solver start ${getDebugPageUrl(altPage)}`);
          }
          try {
            const solved = await solve(altPage, {
              delay: process.env.CI ? 200 : 64,
              wait: process.env.CI ? 7000 : 5000,
            });
            if (debugGooglePopups) {
              console.info(`[google-popup:${secondaryPages.indexOf(altPage) + 1}] solver result=${solved} ${getDebugPageUrl(altPage)}`);
            }
          } catch (error) {
            if (debugGooglePopups) {
              console.error(`[google-popup:${secondaryPages.indexOf(altPage) + 1}] solver error closed=${altPage.isClosed()} ${getDebugPageUrl(altPage)}`, error);
            }
            throw error;
          }
        }
        if (close) {
          await altPage.waitForEvent('close')
        }
      }
    }

    const attemptGoogleSearchReplication = async () => {
      await (typeof triggerButton === 'function' ? await triggerButton() : triggerButton).click();
      await page.waitForTimeout(4000);
    }

    try {
      await attemptGoogleCaptchaSolve();
    } catch (error: any) {
      if (error?.message?.includes('No Audio Found') || error?.message?.includes('No reCAPTCHA detected')) {
        await attemptGoogleSearchReplication();
      } else {
        throw error;
      }
    }
  },

  // Service Worker requests are not interceptable via context.route, so stub the worker's fetch instead.
  async mockServiceWorkerFetchRedirects(
    context: BrowserContext,
    redirects: Array<{urlPrefix: string; finalUrl: string}>,
  ): Promise<void> {
    let [background] = context.serviceWorkers();

    if (!background) {
      background = await context.waitForEvent('serviceworker');
    }

    await background.evaluate((rules: Array<{urlPrefix: string; finalUrl: string}>) => {
      const originalFetch = (self as any).fetch.bind(self);
      (self as any).fetch = async (input: any, init?: any) => {
        const url = typeof input === 'string' ? input : (input?.url ?? String(input));
        const rule = rules.find((candidate) => url.startsWith(candidate.urlPrefix));

        if (rule) {
          const response = new Response('', {status: 200});
          Object.defineProperty(response, 'url', {value: rule.finalUrl});
          return response;
        }

        return originalFetch(input, init);
      };
    }, redirects);
  },

  async findAdWithCondition<T>(page: Page, conditionFn: (...args: any) => Promise<T>): Promise<T> {
    let results;

    for (let i = 0; i < 10; i++) {
      while (await page.$('[data-wwid="loader"]') && !(results = await conditionFn())) {
        try {
          await (await page.$('[data-wwid="loader"]'))?.scrollIntoViewIfNeeded();
        } catch (_) {
          // noop
        }
        await page.waitForTimeout(1000);
      }

      if (results) {
        return results;
      }

      const nextPageArrow = page.locator('.pagination .arrow').nth(1);
      await nextPageArrow.waitFor({state: 'visible'});
      await nextPageArrow.click();
      await page.waitForTimeout(2000);
    }

    throw new Error('Attempted to find ad with condition, but searched through too many pages.');
  },

  async findAdWithConditionNoLoader<T>(page: Page, conditionFn: (...args: any) => Promise<T>): Promise<T> {
    const getCurrentPage = async () => {
      const url = new URL(page.url());
      const pagParam = url.searchParams.get('pag');
      return pagParam ? parseInt(pagParam, 10) : 1;
    };

    const navigateToPage = async (pageNum: number) => {
      const url = new URL(page.url());
      if (pageNum === 1) {
        url.searchParams.delete('pag');
      } else {
        url.searchParams.set('pag', pageNum.toString());
      }
      await utilsPubli.goto(page, url.toString());
      await page.waitForTimeout(2000);
    };

    const startPage = await getCurrentPage();
    let results = await conditionFn();

    if (results) {
      return results;
    }

    for (let offset = 1; offset <= 4; offset++) {
      const backwardPage = startPage - offset;
      const forwardPage = startPage + offset;

      if (backwardPage >= 1) {
        await navigateToPage(backwardPage);
        results = await conditionFn();
        if (results) {
          return results;
        }
      }

      await navigateToPage(forwardPage);
      results = await conditionFn();
      if (results) {
        return results;
      }
    }

    throw new Error('Attempted to find ad with condition, but searched through too many pages.');
  },

  async findAdWithDuplicates(page: Page, forceFind: boolean = false) {
    const getAdWithDuplicates = async () => {
      for (let article of await page.$$('[data-articleid]')) {
        if (await article.$('[data-wwid="duplicates-container"]')) {
          return article;
        }
      }
      return null;
    };

    if (!forceFind) {
      for (let i = 0; i < 5; i++) {
        let result = await getAdWithDuplicates();
        if (result) {
          return result;
        }
        const nextButton = (await page.$$('.pagination .arrow'))[1];
        if (!nextButton) break;
        await nextButton.click();
        await page.waitForTimeout(2000);
      }
    }

    return await utilsPubli.findAdWithCondition(page, getAdWithDuplicates);
  },

  async getDuplicateAdIds(page: Page, firstAd: ElementHandle) {
    const phone = await (await firstAd.$('[data-wwid="phone-number"]')).innerText();
    const firstAdId = await firstAd.getAttribute('data-articleid');
    const duplicateArticleIds: string[] = [];
    let atNav = 0;

    do {
      const articles = await page.locator(`[data-wwphone="${phone}"]`).all();

      if (articles.length) {
        for (let i = 0; i < articles.length; i++) {
          const parent = await articles[i].evaluateHandle(el => el.closest('[data-articleid]'));
          const articleId = await parent.getAttribute('data-articleid');

          if (articleId !== firstAdId) {
            duplicateArticleIds.push(articleId);
          }
        }
      }

      if (!duplicateArticleIds.length) {
        if (atNav > 10) {
          throw new Error('Something is wrong. The duplicate is too far.')
        }
        await page.locator('.pagination .arrow').nth(1).click();
        await page.waitForTimeout(2000);
        ++atNav;
      }
    } while (!duplicateArticleIds.length);
    return duplicateArticleIds;
  },

  async findFirstAdWithPhone(page: Page) {
    return await utilsPubli.findAdWithCondition(page, async () => {
      for (let article of await page.$$('[data-articleid]')) {
        while (await article.$('[data-wwid="loader"]')) {
          await page.waitForTimeout(1000);
        }

        const phone = await article.$('[data-wwid="phone-number"]');
        if (phone && await phone.isVisible()) {
          await article.scrollIntoViewIfNeeded();
          return article;
        }
      }
      return null;
    });
  },

  async findFirstAdWithImageSearch(page: Page) {
    return await utilsPubli.findAdWithCondition(page, async () => {
      for (let article of await page.$$('[data-articleid]')) {
        while (await article.$('[data-wwid="loader"]')) {
          await page.waitForTimeout(1000);
        }

        const button = await article.$('[data-wwid="investigate_img"]');
        if (button && await button.isVisible()) {
          await article.scrollIntoViewIfNeeded();
          return article;
        }
      }
      return null;
    });
  },

  async findFirstAdWithMultipleImages(page: Page) {
    return await utilsPubli.findAdWithCondition(page, async () => {
      for (let article of await page.$$('[data-articleid]')) {
        while (await article.$('[data-wwid="loader"]')) {
          await page.waitForTimeout(1000);
        }

        const count = await article.$('[class="article-img-count-number"]');
        const imageCount = count ? +(await count.innerText()) : 0;
        if (imageCount > 1) {
          await article.scrollIntoViewIfNeeded();
          return article;
        }
      }
      return null;
    });
  },

  async selectAd(page: Page, articleId?: string) {
    let article;

    if (articleId) {
      await page.waitForTimeout(100);
      article = await utilsPubli.findAdWithConditionNoLoader(page, async () => {
        return await page.$(`[data-articleid="${articleId}"]`);
      });
    } else {
      const articles = await page.$$('[data-articleid]');
      article = articles[0];
    }

    if (article) {
      await article.scrollIntoViewIfNeeded();
    }

    return article;
  },

  async assertAdHidden(element: ElementHandle, options: {hidden: boolean, reason?: string} = {hidden: true}) {
    await new Promise(r => setTimeout(r, 300));

    const inner = await element.$('.article-txt-wrap, .ww-inset') || element;
    const opacity = await inner.evaluate(el => getComputedStyle(el as Element).getPropertyValue('opacity'))
    const blendMode = await inner.evaluate(el => getComputedStyle(el as Element).getPropertyValue('mix-blend-mode'))

    expect(opacity).toEqual(options?.hidden ? '0.5' : '1');
    expect(blendMode).toEqual(options?.hidden ? 'luminosity' : 'normal');

    if (options?.reason) {
      expect(await (await element.$('[data-wwid="hide-reason"]')).innerText()).toEqual(`motiv ascundere: ${options.reason}`);
    }
  },

  async getPhoneByArticleId(page: Page, articleId: string): Promise<string> {
    return await page.evaluate((id) => {
      const item = JSON.parse(localStorage.getItem(`ww2:${id.toUpperCase()}`) || '{}');
      return item.phone || '';
    }, articleId);
  },

  async getAdStorageData(page: Page, articleId: string): Promise<any> {
    return await page.evaluate((id) => {
      return JSON.parse(localStorage.getItem(`ww2:${id.toUpperCase()}`) || '{}');
    }, articleId);
  },

  async setAdStorageProp(page: Page, articleId: string, key: string, value: any): Promise<void> {
    await page.evaluate(({id, propKey, propValue}) => {
      const item = JSON.parse(localStorage.getItem(`ww2:${id.toUpperCase()}`) || '{}');
      item[propKey] = propValue;
      localStorage.setItem(`ww2:${id.toUpperCase()}`, JSON.stringify(item));
    }, {id: articleId, propKey: key, propValue: value});
  },

  async getPhoneStorageData(page: Page, phone: string): Promise<any> {
    return await page.evaluate((phone) => {
      return JSON.parse(localStorage.getItem(`ww2:phone:${phone}`) || '{}');
    }, phone);
  },

  async setPhoneStorageProp(page: Page, phone: string, key: string, value: any): Promise<void> {
    await page.evaluate(({phone, key, value}) => {
      const phoneItem = JSON.parse(localStorage.getItem(`ww2:phone:${phone}`) || '{}');
      phoneItem[key] = value;
      localStorage.setItem(`ww2:phone:${phone}`, JSON.stringify(phoneItem));
    }, {phone, key, value});
  },

  async forceAdNewAnalyze(page: Page, id: string, removeKeys: string[] = []): Promise<void> {
    await page.evaluate(({innerId, keys}) => {
      const data = JSON.parse(window.localStorage.getItem(`ww2:${innerId.toUpperCase()}`) || '{}');
      for (const key of keys) {
        delete data[key];
      }
      data.analyzedAt = Date.now() - (1.296e+9 + 1000 * 60);
      window.localStorage.setItem(`ww2:${innerId.toUpperCase()}`, JSON.stringify(data));
    }, {innerId: id, keys: removeKeys});
  },

  async mockAdContentResponse(page: Page, url: string, {title, description, delay}: {title: string, description: string, delay?: number}) {
    await cdpRoute.modifyBody(page, url, ($) => {
      $('.detail-title h1').text(title);
      $('.article-description').text(description);
    }, delay);
  },

  async waitForAdAnalysis(page: Page, id: string, since: number = Date.now(), timeout: number = 30000): Promise<void> {
    await page.waitForFunction(
      ({id, since}) => {
        const rawData = window.localStorage.getItem(`ww2:${id.toUpperCase()}`);
        if (!rawData) {
          return false;
        }

        try {
          const data = JSON.parse(rawData);
          return typeof data.analyzedAt === 'number' && data.analyzedAt >= since;
        } catch (error) {
          console.error('Failed to parse ad data while waiting for analysis:', error);
          return false;
        }
      },
      {id, since},
      {timeout},
    );
  },

  async waitForAllAdsAnalysis(page: Page, timeout: number = 120000): Promise<void> {
    const ids = await page.$$eval('[data-articleid]', elements =>
      elements.map(element => element.getAttribute('data-articleid') || '')
    );
    const uniqueIds = [...new Set(ids.filter(Boolean))];

    await Promise.all(uniqueIds.map(async id => {
      try {
        await utilsPubli.waitForAdAnalysis(page, id, 0, timeout);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Failed waiting for analysis of ad ${id}: ${message}`);
      }
    }));
  },

  async mockAdContent(page: Page, article: ElementHandle, title: string, description: string) {
    const id = await article.getAttribute('data-articleid');
    const url = await (await article.$('.article-title a')).getAttribute('href');

    await cdpRoute.modifyBody(page, url, ($) => {
      $('.detail-title h1').text(title);
      $('.article-description').text(description);
    });

    return await reloadForAdAnalysis(page, id);
  },

  async getPhoneAds(page: Page, phone: string): Promise<string[]> {
    return await page.evaluate((innerPhone) => {
      const data = JSON.parse(window.localStorage.getItem(`ww2:phone:${innerPhone}`) || '{}');
      return (data.ads || []).map((entry: string) => entry);
    }, phone);
  },

  async findAdWithoutDuplicates(page: Page) {
    return await utilsPubli.findAdWithCondition(page, async () => {
      for (let article of await page.$$('[data-articleid]')) {
        if (await article.$('[data-wwid="duplicates-container"]')) {
          continue;
        }
        const phone = await article.$('[data-wwid="phone-number"]');
        if (phone && await phone.isVisible()) {
          await article.scrollIntoViewIfNeeded();
          return article;
        }
      }
      return null;
    });
  },

  async blockAllAdLoadsExceptPhone(page: Page, phone: string): Promise<void> {
    const phoneAdUrlIds = (await utilsPubli.getPhoneAds(page, phone))
      .map(item => item.split('|')[1].split('/').pop());

    await page.route('https://www.publi24.ro/anunturi/**/*.html', (route) => {
      if (phoneAdUrlIds.some(url => route.request().url().includes(url))) {
        return route.continue();
      }
      return route.abort();
    });
  },
};

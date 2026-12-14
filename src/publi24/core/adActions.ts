import {adData} from "./adData";
import {misc} from "./misc";
import {IS_AD_PAGE} from "./globals";
import {WWBrowserStorage} from "./browserStorage";
import {AutoHideCriterias, WWStorage} from "./storage";
import {IS_MOBILE_VIEW, IS_PROMOTER, IS_SAFARI_IOS} from "../../common/globals";
import {AUTO_HIDE_CRITERIA} from "./hideReasons";
import {utils} from "../../common/utils";
import {BrowserError} from "../../common/page";
import {WWMemoryStorage} from "./memoryStorage";
import {publi24ImageAnalysis} from "./publi24ImageAnalysis";
import {textParser, type AdContentTuple} from "./textParser";

export type {AdContentTuple} from "./textParser";

async function investigateAdContent(item: Element, priority: number): Promise<AdContentTuple[]> {
  const page = await adData.loadInAdPage(item, undefined, priority);
  const title: string = utils.removeDiacritics(adData.getPageTitle(page));
  const content: string = utils.removeDiacritics(adData.getPageTitle(page) + ' ' + adData.getPageDescription(page));

  utils.debugLog('Analyzing content', {content: content.trim().substring(0, 200) + '...'});

  return textParser.extractAdContentDataFromText(title, content);
}


async function acquirePhoneNumber(item: Element, id: string, priority: number): Promise<string | false> {
  let phone: string | undefined;
  let adPage: Document = await adData.loadInAdPage(item, undefined, priority);

  if (IS_MOBILE_VIEW) {
    const phoneNumberMatch = adPage.body.innerHTML.match(/var cnt = ['"](\d+)['"]/);
    if (phoneNumberMatch) {
      phone = phoneNumberMatch[1];
    }
  } else {
    let phoneNumberEncrypted: string | undefined | null;
    if (IS_AD_PAGE()) {
      phoneNumberEncrypted = document.querySelector<HTMLInputElement>('[id="EncryptedPhone"]')?.value;
    } else {
      phoneNumberEncrypted = await adData.acquireEncryptedPhoneNumber(item);
    }


    if (phoneNumberEncrypted) {
      const response = await fetch('https://www.publi24.ro/DetailAd/PhoneNumberImages?Length=8', {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({
          'EncryptedPhone': phoneNumberEncrypted,
          'body': '',
          'X-Requested-With': 'XMLHttpRequest'
        })
      });
      if (!response.ok) {
        const error = new Error(`Phone number image fetch failed: ${response.status}`) as BrowserError;
        error.code = response.status;
        throw error;
      }
      const phoneNumberImgBase64 = await response.text();
      phone = await misc.readNumbersFromBase64Png(phoneNumberImgBase64);
    }
  }

  if (!phone || !phone.trim()) {
    const text = adData.getPageTitle(adPage) + ' ' + adData.getPageDescription(adPage);
    phone = textParser.extractPhoneFromText(text);
  }

  if (!phone || !phone.trim()) {
    const previousPhone = WWStorage.getAdPhone(id);
    if (previousPhone) {
      WWStorage.removePhoneAd(previousPhone, id);
    }
    WWStorage.setAdNoPhone(id);
    return false;
  }

  const trimmedPhone = phone.trim();
  const previousPhone = WWStorage.getAdPhone(id);
  const previousPhoneAdIds = previousPhone
    ? new Set(WWStorage.getPhoneAds(previousPhone).map(adUuid => adUuid.id.toUpperCase()))
    : new Set<string>();
  const previousPhoneHadOnlyThisAd = previousPhoneAdIds.size === 1 && previousPhoneAdIds.has(id.toUpperCase());

  WWStorage.setAdPhone(id, trimmedPhone, {url: adData.getItemUrl(item)});

  if (
    previousPhone
    && previousPhone !== trimmedPhone
    && previousPhoneHadOnlyThisAd
    && WWStorage.getFavorites().includes(previousPhone)
  ) {
    WWStorage.toggleFavorite(previousPhone);
    WWStorage.toggleFavorite(trimmedPhone, true);
  }

  if (WWStorage.hasAdNoPhone(id)) {
    WWStorage.setAdNoPhone(id, false);
  }

  return trimmedPhone;
}

function applyAutoHiding(phoneNumber: string, id: string, contentData: AdContentTuple[]): void {
  utils.debugLog('applyAutoHiding called', {phoneNumber, id, contentDataKeys: contentData.map(([k]) => k)});

  const criterias: AutoHideCriterias = WWStorage.getAutoHideCriterias();
  const matched: string[] = [];
  const matchedCriteria: any[] = [];

  for (let [criteria, props] of Object.entries(AUTO_HIDE_CRITERIA)) {
    if (!WWStorage.isAutoHideCriteriaEnabled(criteria as keyof AutoHideCriterias)) {
      continue;
    }

    const dataItem = contentData.find(([key]) => key === props.value);
    utils.debugLog(`Checking ${criteria}`, {dataItem, condition: !!dataItem && props.condition(criterias, dataItem[1])});

    if (dataItem && props.condition(criterias, dataItem[1])) {
      matched.push(props.reason(criterias));
      matchedCriteria.push(props);
      utils.debugLog(`Matched criteria: ${criteria}`, props.reason(criterias));
    }
  }

  if (matched.length) {
    const phoneCriteria = matchedCriteria.filter(props => props !== AUTO_HIDE_CRITERIA.onlyTrips);
    const expirableCriteria = matchedCriteria.find(props => props.expireDays);
    const resetTimestamp = expirableCriteria
      ? Date.now() + (expirableCriteria.expireDays * 24 * 60 * 60 * 1000)
      : null;

    utils.debugLog('Auto-hiding ad', {matched, phoneNumber, hidePhone: phoneCriteria.length > 0});
    WWStorage.setAdVisibility(id, false);

    if (phoneCriteria.length) {
      // Some criteria affect the phone itself, so hide it for all of its ads.
      WWStorage.setAdHiddenReason(id, null);
      WWStorage.setAdHideResetAt(id, null);
      WWStorage.setPhoneHidden(phoneNumber, true);
      WWStorage.setPhoneHiddenReason(phoneNumber, 'automat: ' + matched.join(' / '));

      if (resetTimestamp) {
        WWStorage.setPhoneHideResetAt(phoneNumber, resetTimestamp);
        utils.debugLog('Set hideResetAt', {phoneNumber, resetTimestamp, expireDays: expirableCriteria!.expireDays});
      }
    } else {
      // Only-trips criteria hide just this ad and must never hide the phone.
      WWStorage.setAdHiddenReason(id, 'automat: ' + matched.join(' / '));
      WWStorage.setAdHideResetAt(id, resetTimestamp);
      utils.debugLog('Set ad hideResetAt', {id, resetTimestamp, expireDays: expirableCriteria?.expireDays});
    }
  } else {
    utils.debugLog('No auto-hide criteria matched', {phoneNumber, availableData: contentData});
  }
}

async function searchPhoneResults(id: string, phoneNumber: string, item: HTMLElement, windowRef: Window | null): Promise<void> {
  WWMemoryStorage.setAdAnalyzeError(id, null);
  WWStorage.incrementPhoneSearchClickCount();

  try {
    utils.throwInTestingIfConfigured();

    await WWBrowserStorage.set(`ww:search_started_for`, { wwid: id, manual: WWStorage.isManualPhoneSearchEnabled() });
    await WWBrowserStorage.set(`ww:search_results:${id}`, null);

    const urlMatch: RegExpMatchArray | null = adData.getItemUrl(item).match(/\/([^./]+)\.html/);
    const addUrlId: string = urlMatch ? urlMatch[1] : '';
    const adIdSearchTerm: string = addUrlId;
    const encodedSearch: string = encodeURIComponent(adIdSearchTerm ? `"${phoneNumber}" OR ${adIdSearchTerm}` : `"${phoneNumber}"`);
    const searchUrl = `https://www.google.com/search?q=${encodedSearch}`;

    if (windowRef) {
      WWMemoryStorage.setPhoneSearchLoading(id, true);

      windowRef.location = searchUrl;

      let finished = false;
      let closedInterval: ReturnType<typeof setInterval> | null = null;

      const finishPhoneSearch = (): void => {
        if (finished) {
          return;
        }
        finished = true;

        if (closedInterval) {
          clearInterval(closedInterval);
        }

        WWMemoryStorage.setPhoneSearchLoading(id, false);
        WWStorage.setInvestigatedTime(id, Date.now());
      };

      WWBrowserStorage.when(`ww:search_started_for`, null, finishPhoneSearch);

      // Fallback for a search tab that is closed without clearing the flag
      // (e.g. closed by the user, or the child never got to write it).
      // Orion needs this; other browsers clear the flag reliably from the tab.
      if (IS_SAFARI_IOS) {
        closedInterval = setInterval(async () => {
          if (!windowRef?.closed) {
            return;
          }

          clearInterval(closedInterval!);

          try {
            const data = await WWBrowserStorage.get('ww:search_started_for');
            const startedFor = data['ww:search_started_for'];

            if (!(data as any).__from__cache && startedFor && startedFor.wwid === id) {
              await WWBrowserStorage.set('ww:search_started_for', null);
            }
          } catch (error) {
            console.error('Error clearing phone search state:', error);
          }

          finishPhoneSearch();
        }, 500);
      }
    }

    if (IS_SAFARI_IOS && windowRef) {
      setTimeout(() => windowRef.location = `${searchUrl}&br=orion`, 400);
    }
  } catch (error) {
    WWMemoryStorage.setAdAnalyzeError(id, "Eroare căutare rezultate telefon: " + misc.formatError(error));
    throw error;
  }
}

export const adActions = {
  resetExpiredHides(phone: string, id: string): boolean {
    utils.debugLog('checkExpiredHide called', {phone});

    const hideResetAt = WWStorage.getPhoneHideResetAt(phone);
    const hideReason = WWStorage.getPhoneHiddenReason(phone);
    utils.debugLog('Hide reset check', {phone, hideResetAt, hideReason, now: Date.now()});

    if (!hideResetAt) {
      utils.debugLog('No hideResetAt timestamp, hide will not expire', {phone});
      return false;
    }

    if (Date.now() >= hideResetAt) {
      utils.debugLog('Resetting expired hide', {phone, hideResetAt, hideReason});
      WWStorage.setPhoneHidden(phone, false);
      WWStorage.setAdVisibility(id, true);
      return true;
    }

    utils.debugLog('Hide not yet expired', {phone, timeLeft: hideResetAt - Date.now()});
    return false;
  },

  resetExpiredAdHides(id: string): boolean {
    const hideResetAt = WWStorage.getAdHideResetAt(id);
    const hideReason = WWStorage.getAdHiddenReason(id);
    utils.debugLog('Ad hide reset check', {id, hideResetAt, hideReason, now: Date.now()});

    if (!hideResetAt) {
      return false;
    }

    if (Date.now() >= hideResetAt) {
      utils.debugLog('Resetting expired ad hide', {id, hideResetAt, hideReason});
      WWStorage.setAdVisibility(id, true);
      WWStorage.setAdHiddenReason(id, null);
      WWStorage.setAdHideResetAt(id, null);
      return true;
    }

    return false;
  },

  setItemVisible(item: HTMLElement, v: boolean): void {
    const target = item.querySelector<HTMLElement>('.article-txt-wrap, .ww-inset');

    if (target) {
      target.style.opacity = v ? '1' : '0.5';
      target.style.mixBlendMode = v ? 'initial' : 'luminosity';
    }
  },

  adSeen(item: HTMLElement, id: string) {
    const currentSeen = WWStorage.getSeenTime(id);
    const date = adData.getItemDate(item);
    if (date) {
      WWStorage.setSeenTime(id, date.getTime())
    }
    return currentSeen
  },

  async investigateNumberAndSearch(item: HTMLElement, id: string, search: boolean = true, priority: number = 100): Promise<boolean> {
    let windowRef: Window | null = search ? window.open() : null;
    let phoneNumber: string | false, contentData: AdContentTuple[];

    try {
      [phoneNumber, contentData] = await Promise.all([
        acquirePhoneNumber(item, id, priority),
        investigateAdContent(item, priority)
      ]);

      contentData
        .filter(([key]) => ['age', 'weight', 'height'].includes(key))
        .forEach(([key, value]: AdContentTuple) =>
          WWStorage.setAdProp(id, key, value))

      if (!phoneNumber) {
        WWStorage.setAnalyzedTime(id, Date.now());
        return false;
      }

      contentData.forEach(([key, value]: AdContentTuple) =>
        WWStorage.setPhoneProp(phoneNumber as string, key, value))

      if (WWStorage.isPhoneHidden(phoneNumber)) {
        adActions.setItemVisible(item, false);
      } else if (WWStorage.isAutoHideEnabled()) {
        applyAutoHiding(phoneNumber, id, contentData);
      }

      WWStorage.setAnalyzedTime(id, Date.now());
    } catch (error) {
      WWMemoryStorage.setAdAnalyzeError(id, 'Eroare analiză anunț: ' + misc.formatError(error));
      throw error;
    }

    if (search && windowRef) {
      await searchPhoneResults(id, phoneNumber, item, windowRef);
    }

    return true;
  },

  createInvestigateImgClickHandler(id: string, item: HTMLElement): (this: GlobalEventHandlers, e: MouseEvent) => Promise<void> {
    const imageToLensUrl = (imgLink: string): string => {
      const encodedLink = encodeURIComponent(imgLink);
      const addLanguage = localStorage.getItem('_pw_init') !== 'true'
        && !IS_PROMOTER;
      return `https://lens.google.com/uploadbyurl?url=${encodedLink}${addLanguage ? '&hl=ro' : ''}`;
    }
    const openImageInvestigation = (imgLink: string) => window.open(imageToLensUrl(imgLink));

    return async function (this: GlobalEventHandlers, e: MouseEvent): Promise<void> {
      e.preventDefault();
      e.stopPropagation();

      WWMemoryStorage.setImageSearchError(id, null);
      WWMemoryStorage.setImageSearchLoading(id, true);
      WWStorage.incrementImageSearchClickCount();

      if (this) (this as HTMLButtonElement).disabled = true;

      try {
        utils.throwInTestingIfConfigured();

        await WWBrowserStorage.set(`ww:image_results:${id}`, null);
        await WWStorage.clearAdPubli24Statuses(id);
        let imgs: string[] = await adData.acquireSliderImages(item);

        const done = async (): Promise<void> => {
          WWMemoryStorage.setImageSearchLoading(id, false);
          WWStorage.setAdImagesInvestigatedTime(id, Date.now());

          try {
            await publi24ImageAnalysis.analyzeFoundImages(id, item);
          } finally {
            if (this) (this as HTMLButtonElement).disabled = false;
          }
        }

        await WWBrowserStorage.set(`ww:img_search_started_for`, {
          wwid: id,
          count: imgs.length,
          imgs: imgs.map(url => imageToLensUrl(url)),
          manual: WWStorage.isManualImageSearchEnabled(),
        });

        if (IS_MOBILE_VIEW && imgs.length > 0) {
          openImageInvestigation(imgs[0]);
        }
        else {
          imgs.forEach(img => openImageInvestigation(img));
        }

        let searchFinished = false;

        const interval = setInterval(async() => {
          if (searchFinished) {
            return;
          }

          const results = await WWBrowserStorage.get(`ww:img_search_started_for`);
          const searchData = results[`ww:img_search_started_for`];

          if (
            !searchData || searchData.count === 0
            // The storage bridge stayed unavailable long enough that the cached
            // value is all we have. Finish rather than polling forever.
            || (results as any).__from__cache
          ) {
            searchFinished = true;
            clearInterval(interval);
            done().catch(error => console.error('Error finishing image analysis:', error));
          }
        }, 300);
      } catch (error) {
        WWMemoryStorage.setImageSearchError(id, "Eroare la cautare rezultate imagine: " + misc.formatError(error));
        WWMemoryStorage.setImageSearchLoading(id, false);
        if (this) (this as HTMLButtonElement).disabled = false;
        throw error;
      }
    };
  },

  async findVisibleAd (afterArticleId?: string | null): Promise<string | null> {
    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

    const getNextPageArrow = (): HTMLElement | null => {
      const paginationArrows = document.querySelectorAll<HTMLLinkElement>('.pagination .arrow');
      if (!paginationArrows.length) return null;
      const lastArrowLink = paginationArrows[paginationArrows.length - 1].querySelector('a');
      if (!lastArrowLink) return null;
      const currentPageMatch = window.location.search.match(/[?&]pag=(\d+)/);
      const currentPage = currentPageMatch ? parseInt(currentPageMatch[1], 10) : 1;
      const arrowHref = lastArrowLink.getAttribute('href') || '';
      const arrowPageMatch = arrowHref.match(/[?&]pag=(\d+)/);
      const arrowPage = arrowPageMatch ? parseInt(arrowPageMatch[1], 10) : 1;
      return arrowPage > currentPage ? lastArrowLink : null;
    };

    const goToNextPage = (): Promise<never> => new Promise(() => {
      WWStorage.setFindNextVisibleAd(true);
      setTimeout(() => getNextPageArrow()!.click(), 600);
    });

    const isVisible = (ad: HTMLDivElement) =>
      adData.getItemVisibility(ad.getAttribute('data-articleid') as string)
      && getComputedStyle(ad).display !== 'none';

    // @ts-ignore
    const ads: HTMLDivElement[] = [...document.querySelectorAll<HTMLDivElement>('[data-articleid]')];

    let candidates = ads.filter((ad) => isVisible(ad));

    if (afterArticleId) {
      const idx = candidates.findIndex(ad => ad.getAttribute('data-articleid') === afterArticleId);
      if (idx !== -1) candidates = candidates.slice(idx + 1);

        // If already scrolled past manually, skip.
        const midpoint = window.innerHeight / 2;
        candidates = candidates.filter(ad => ad.getBoundingClientRect().top > midpoint);
    }

    const staleAds = ads.filter((ad) => adData.isStaleAnalyze(ad.getAttribute('data-articleid') as string));

    if (!candidates.length) {
      if (!getNextPageArrow()) {
        WWStorage.setFindNextVisibleAd(false);
        return null;
      }
      return goToNextPage();
    } else if (!WWStorage.isNextOnlyVisibleEnabled()) {
      adActions.scrollIntoView(candidates[0]);
      if (!afterArticleId) {
        setTimeout(() => adActions.scrollIntoView(candidates[0]), 650);
        await wait(1650);
      } else {
        await wait(800);
      }
      WWStorage.setFindNextVisibleAd(false);
      return candidates[0].getAttribute('data-articleid');
    } else {
      for (const ad of candidates) {
        const articleId = ad.getAttribute('data-articleid') as string;

        adActions.scrollIntoView(ad);

        if (!staleAds.includes(ad)) {
          setTimeout(() => adActions.scrollIntoView(ad), 50);
          await wait(800);
          WWStorage.setFindNextVisibleAd(false);
          return articleId;
        }

        const remainedVisible = await new Promise<boolean>((resolve) => {
          const maxChecks = 280; // 10.5s
          let checks = 0;

          const interval = setInterval(() => {
            if (WWStorage.getAnalyzedAt(articleId) || ++checks >= maxChecks) {
              clearInterval(interval);
              resolve(isVisible(ad));
            }
          }, 50);
        });

        if (remainedVisible) {
          adActions.scrollIntoView(ad);
          if (!afterArticleId) {
            setTimeout(() => adActions.scrollIntoView(ad), 850);
            await wait(1650);
          } else {
            await wait(800);
          }
          WWStorage.setFindNextVisibleAd(false);
          return articleId;
        }
      }

      if (!getNextPageArrow()) {
        WWStorage.setFindNextVisibleAd(false);
        return null;
      }
      return goToNextPage();
    }
  },

  scrollIntoView(element: HTMLElement, options: {smooth?: boolean} = {}) {
    const panel = element.querySelector<HTMLElement>('[data-wwid="control-panel"]');
    const target = panel ?? element;
    const offset = panel
      ? (IS_MOBILE_VIEW ? -320 : -350)
      : (IS_MOBILE_VIEW ? -100 : -130);
    const behavior = options?.smooth === false ? 'instant' : 'smooth';

    const scrollParent = utils.getScrollParent(element);

    utils.debugLog('Scrolling to ad ' + element.getAttribute('data-articleid'), {
      window: scrollParent === window,
    });

    if (scrollParent === window) {
      const top = target.getBoundingClientRect().top + window.scrollY + offset;

      // In tests somehow, or with Electron, it only works with this line.
      window.scrollTo({ top: window.scrollY, behavior: 'instant' });
      setTimeout(() => window.scrollTo({ top, behavior }), 20);
    } else {
      const scrollEl = scrollParent as HTMLElement;
      const top = scrollEl.scrollTop + target.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + offset;

      setTimeout(() => scrollEl.scrollTo({ top, behavior }), 20);
    }
  }
}

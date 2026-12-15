import {dateLib} from "./dateLib";
import {misc} from "./misc";
import {IS_AD_PAGE} from "./globals";
import {AdUuid, WWStorage} from "./storage";
import {inspectorEscorteApi, InspectorAd} from "./inspectorEscorteApi";
import {IS_MOBILE_VIEW} from "../../common/globals";
import {BrowserError, page} from "../../common/page";
import {utils} from "../../common/utils";

export interface AdData {
  IS_MOBILE_VIEW: boolean;
  id: string;
  url: string;
  phone: string | null | undefined;
  qrCode: string | null;
  title: string;
  description: string;
  image: string | null | undefined;
  imageCount: number;
  location: string | null | undefined;
  date: string;
  timestamp: number;
  isDateOld: boolean;
  isLocationDifferent: boolean;
  isDifferentSector: boolean;
}

export interface AdLoadResult {
  ads: AdData[];
  errors: string[];
}

export interface FavoritesData {
  inLocation: AdData[];
  notInLocation: AdData[];
  noAds: string[];
  errors: string[];
}

const NOT_FOUND = Symbol('not_found');

function normalizeLocationPart(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeLocationForComparison(value: string): string {
  // Faceted city filters use slugs like "sector-3", while ad pages render "Sector 3".
  return normalizeLocationPart(value.replace(/-/g, ' ')).toLocaleLowerCase();
}

function isLocationPartInLocation(part: string, location: string): boolean {
  return normalizeLocationForComparison(location).includes(normalizeLocationForComparison(part));
}

function getSectorNumber(value: string): number | null {
  const match = normalizeLocationForComparison(value).match(/^sector(?:ul)?\s*(\d+)$/);
  return match ? Number(match[1]) : null;
}

function getLocationSector(location: string): number | null {
  for (const part of location.split(',')) {
    const sector = getSectorNumber(part);
    if (sector !== null) {
      return sector;
    }
  }

  return null;
}

function isBucharestLocation(location: string): boolean {
  return location
    .split(',')
    .some((part) => normalizeLocationForComparison(part) === 'bucuresti');
}

function parsePubli24Date(input: string): Date | null {
  const dayFirstMatch = input.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (dayFirstMatch) {
    const [, dayText, monthText, yearText, hourText, minuteText, secondText = '0'] = dayFirstMatch;
    const date = new Date(
      Number(yearText),
      Number(monthText) - 1,
      Number(dayText),
      Number(hourText),
      Number(minuteText),
      Number(secondText),
    );

    if (
      date.getFullYear() === Number(yearText)
      && date.getMonth() === Number(monthText) - 1
      && date.getDate() === Number(dayText)
      && date.getHours() === Number(hourText)
      && date.getMinutes() === Number(minuteText)
      && date.getSeconds() === Number(secondText)
    ) {
      return date;
    }

    return null;
  }

  const legacyMatch = input.match(/\d+\/\d+\/\d+\s+\d+:\d+:\d+\s+(?:AM|PM)/);
  if (legacyMatch) {
    const date = new Date(legacyMatch[0]);
    return isNaN(date.getTime()) ? null : date;
  }

  return null;
}

async function loadInspectorEscorteAd(phone: string, ad: InspectorAd, priority: number): Promise<AdUuid | typeof NOT_FOUND | null> {
  const publi24Url = ad.urls.publi24
    // Ensure caching works and we don't double load the page.
    .replace('/-/', '/titlu-sters/');

  let itemPage: Document;

  try {
    itemPage = await adData.loadInAdPage(publi24Url, undefined, priority);
  } catch (e) {
    const error = e as BrowserError;
    if (error.code && error.code >= 400 && error.code <= 499 && error.code !== 429) {
      return NOT_FOUND;
    }

    console.error(`Failed loading Inspector Escorte ad page for ${publi24Url}:`, e);
    return null;
  }

  const idElement = itemPage.querySelector<HTMLElement>('[data-url^="/DetailAd/IncrementViewHit"]');
  if (!idElement) {
    return null;
  }

  const id = idElement.getAttribute('data-url')!.replace(/^.*?adid=([^&]+)&.*$/, '$1').toUpperCase();
  const existingPhone = WWStorage.getAdPhone(id);

  if (existingPhone && existingPhone !== phone) {
    // Inspector data is not authoritative for an ad that already has a phone.
    // Force a page-derived re-analysis the next time the ad is registered.
    WWStorage.delAdProp(id, 'analyzedAt');
  } else {
    WWStorage.setAdPhone(id, phone, {
      url: publi24Url,
      firstSeenAt: new Date(ad.created_at).getTime(),
    });
    WWStorage.setSeenTime(id, new Date(ad.updated_at).getTime());
  }

  return {id, url: publi24Url};
}

export const adData = {
  getPageDate(itemPage: Document): Date {
    const dateText = itemPage.querySelector<HTMLElement>('[itemprop="validFrom"], .detail-info div i, .valid-from')?.textContent?.trim();
    if (!dateText) {
      return new Date(0);
    }
    return parsePubli24Date(dateText) || new Date(0);
  },

  getPageImage(itemPage: Document): string | undefined {
    if (IS_MOBILE_VIEW) {
      const bgImageMatch = itemPage.querySelector<HTMLElement>('[itemprop="associatedMedia"] li')?.style.background?.match(/url\(['"]([^'"]+)['"]\)/);
      return bgImageMatch ? bgImageMatch[1] : undefined;
    }

    return itemPage.querySelector<HTMLImageElement>('[itemprop="image"], .detailViewImg')?.src;
  },

  getPageImageCount(itemPage: Document): number {
    const countText = itemPage.querySelector<HTMLElement>('.detailViewCountImages')?.textContent;
    const countMatch = countText?.match(/\b\d+\s*\/\s*(\d+)\b/);

    return countMatch ? Number(countMatch[1]) : 0;
  },

  getItemDate(item: Element) {
    if (item.getAttribute('data-ww-replica-ad') === '1') {
      const seenTimestamp = item.getAttribute('data-ww-seen-time')!;
      return new Date(Number(seenTimestamp));
    }

    if (IS_AD_PAGE()) {
      const dateEl = IS_MOBILE_VIEW
        ? document.querySelector<HTMLElement>('.valid-from')
        : document.querySelector<HTMLElement>('.detail-info > div:last-child');
      const dateText = dateEl?.textContent?.trim();
      if (!dateText) {
        return null;
      }

      return parsePubli24Date(dateText);
    } else {
      const dateEl = item.querySelector<HTMLElement>('[class="article-date"]');
      if (!dateEl) {
        return null;
      }
      return utils.parseRomanianDate(dateEl.innerText);
    }
  },

  getPageDescription(itemPage: Document): string {
    const descriptionElement = itemPage.querySelector<HTMLElement>('[itemscope] [itemprop="description"], .article-description');
    if (!descriptionElement) {
      return '';
    }
    return descriptionElement.innerHTML
      .replace(/<[^>]*>/gi, ' ')
      .replace(/\s+/g, ' ')
      .replace(/Publi24_\d+/, '')
      .replace(/ID anunț\s*:\s*\d+/, '')
      .trim();
  },

  getPageTitle(itemPage: Document): string {
    const titleElement = itemPage.querySelector<HTMLHeadingElement>('[itemscope] h1[itemprop="name"], .article-detail h1, .detail-title h1');
    return titleElement ? titleElement.innerHTML : '';
  },

  getItemLocationParts(item: Element | Document | string, itemIsOnAdPage: boolean = false): string[] {
    let locationText: string | null | undefined;

    if (typeof item === "string") {
      locationText = item;
    } else {
      if (IS_AD_PAGE() || itemIsOnAdPage) {
        const targetElement = (item instanceof Element) ? item : item.body;
        if (targetElement) {
          if (IS_MOBILE_VIEW) {
            locationText = targetElement.querySelector<HTMLElement>('.location')?.innerText;
          } else {
            locationText = targetElement.querySelector<HTMLElement>('[itemtype="https://schema.org/Place"], .detail-info div p')?.innerText;
          }
        }
      }

      if (!locationText) {
        locationText = item.querySelector<HTMLElement>('.article-location')?.innerText;
      }
    }

    if (!locationText) {
      return [];
    }

    return locationText
      .trim()
      .split(',')
      .map((part: string) => normalizeLocationPart(part))
      .filter(Boolean);
  },

  getItemLocation(item: Element | Document | string, itemIsOnAdPage: boolean = false): string {
    return adData.getItemLocationParts(item, itemIsOnAdPage).sort().join(', ');
  },

  getItemUrl(itemOrUrl: Element | string): string {
    if (typeof itemOrUrl === 'string') {
      return itemOrUrl;
    }
    if (itemOrUrl.className.indexOf('article-item') === -1) {
      return location.toString();
    }
    const linkElement = itemOrUrl.querySelector<HTMLAnchorElement>('.article-title a');
    return linkElement ? linkElement.href : location.toString(); // Provide fallback
  },

  isDueToPhoneHidden(id: string): boolean {
    const phone = WWStorage.getAdPhone(id);
    const wasItemHidden = !WWStorage.isAdVisible(id);
    const wasPhoneHidden = phone ? WWStorage.isPhoneHidden(phone) : false;

    return !wasItemHidden && wasPhoneHidden;
  },

  getItemVisibility(id: string): boolean {
    const phone: string | null | undefined = WWStorage.getAdPhone(id);
    const isItemVisible: boolean = WWStorage.isAdVisible(id);
    const isPhoneHidden: boolean = phone ? WWStorage.isPhoneHidden(phone) : false;

    return isItemVisible && !isPhoneHidden;
  },

  isStaleAnalyze(id: string) {
    return WWStorage.getAnalyzedAt(id) === undefined
      || Date.now() - (WWStorage.getAnalyzedAt(id) || 0) > 1.296e+9 // 15 days;
  },

  hasAdNewerDuplicate(id: string) {
    const phone = WWStorage.getAdPhone(id);

    if (!phone) {
      return false;
    }

    const allAdIds = WWStorage.getPhoneAds(phone).map(adUuid => adUuid.id);
    const otherAdIds = allAdIds.filter(adId => id !== adId);
    const thisSeenTime = WWStorage.getSeenTime(id) || 0;

    if (!otherAdIds.length) {
      return false;
    }

    let newestTime = 0;
    otherAdIds.forEach(adId => {
      const time = WWStorage.getSeenTime(adId) || 0;
      if (time > newestTime) {
        newestTime = time;
      }
    });

    if (thisSeenTime === newestTime) {
      const firstWithTime = allAdIds.filter((id) => {
        const time = WWStorage.getSeenTime(id) || 0;
        return time === thisSeenTime;
      })[0];

      return firstWithTime !== id;
    }

    return thisSeenTime < newestTime;
  },

  async loadInAdPage(itemOrUrl: Element | string | null, _url?: string, priority?: number, signal?: AbortSignal): Promise<Document> {
    const url: string = _url || (itemOrUrl ? adData.getItemUrl(itemOrUrl) : '');

    if (!url) {
      throw new Error("loadInAdPage requires a valid URL");
    }

    return page.load(url, {priority, signal});
  },

  async loadInAdsData(
    adUuids: AdUuid[],
    clean?: (failedId: string) => void,
    priority?: number,
    onProgress?: (completed: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<AdLoadResult> {
    let locationParts: string[] = [];
    let isBucharestSelection = false;
    let selectedBucharestSector: number | null = null;
    if (!IS_AD_PAGE()) {
      const countyInput = document.querySelector<HTMLInputElement>('[data-faceted="county_name"]');
      const locationInput = document.querySelector<HTMLInputElement>('[data-faceted="city_name"]');
      const countyName = countyInput?.value ?? '';
      const cityName = locationInput?.value || locationInput?.getAttribute('data-slug') || '';

      isBucharestSelection = normalizeLocationForComparison(countyName) === 'bucuresti';
      selectedBucharestSector = isBucharestSelection ? getSectorNumber(cityName) : null;

      if (countyName) {
        locationParts.push(countyName.toLocaleLowerCase());
      }
      if (cityName) {
        locationParts.push(cityName.toLocaleLowerCase());
      }
    }

    const errors: string[] = [];
    const total = adUuids.length;
    let completed = 0;
    onProgress?.(0, total);

    const itemDataPromises = adUuids.map((adUuid) => (async (): Promise<AdData | null> => {
      if (signal?.aborted) {
        return null;
      }

      const {id, url} = adUuid;
      let itemPage: Document;

      try {
        itemPage = await adData.loadInAdPage(url, undefined, priority, signal);
      } catch (e) {
        if (signal?.aborted || (e instanceof Error && e.name === 'AbortError')) {
          return null;
        }

        const error = e as BrowserError;
        if ((error.code === 404 || error.code === 410)) {
          if (clean) {
            clean(id);
          }
          console.warn(`Ad page not found ${id}:`, e);
        } else {
          errors.push(`Eroare la încărcarea anunțului ${id}: ${error.message || error.code || 'eroare necunoscută'}`);
          console.error(`Failed loading ad data for ${id}:`, e);
        }
        return null;
      }

      try {
        const date = adData.getPageDate(itemPage);
        const dateDiffDays = dateLib.dayDiff(date);
        const pageLocationText = adData.getItemLocation(itemPage, true);
        const pageSector = getLocationSector(pageLocationText);
        // București ads stay "in location" when the current listing is București or any of its
        // sectors; a different sector is still surfaced via isDifferentSector (yellow highlight).
        const isSameBucharestLocation = isBucharestSelection && isBucharestLocation(pageLocationText);

        const phone = WWStorage.getAdPhone(id);
        let qrCode: string | null = null;
        if (phone) {
          try {
            qrCode = await misc.getPhoneQrCode(phone);
          } catch (qrError) {
            console.error(`Failed to generate QR code for ${phone}:`, qrError);
          }
        }

        return {
          IS_MOBILE_VIEW,
          id,
          url,
          phone,
          qrCode,
          title: adData.getPageTitle(itemPage),
          description: adData.getPageDescription(itemPage).substring(0, 290),
          image: adData.getPageImage(itemPage),
          imageCount: adData.getPageImageCount(itemPage),
          location: pageLocationText,
          date: dateLib.diffDaysToDisplay(dateDiffDays, date),
          timestamp: date.getTime(),
          isDateOld: dateDiffDays >= 2,
          isLocationDifferent: locationParts.length > 0 && pageLocationText
            ? !isSameBucharestLocation && locationParts.some(l => !isLocationPartInLocation(l, pageLocationText))
            : false,
          isDifferentSector: selectedBucharestSector !== null
            && isBucharestLocation(pageLocationText)
            && pageSector !== null
            && pageSector !== selectedBucharestSector,
        };
      } catch (processingError) {
        console.error(`Failed processing ad data for ${id} after load:`, processingError);
        return null;
      }
    })().finally(() => {
      completed++;
      onProgress?.(completed, total);
    }));

    const resolvedItemData = await Promise.all(itemDataPromises);

    const ads = resolvedItemData
      .filter((f): f is AdData => f !== null)
      .sort((a, b) => b.timestamp - a.timestamp);

    return {ads, errors};
  },

  async fetchInspectorEscorteAds(phone: string): Promise<InspectorAd[]> {
    return (await inspectorEscorteApi.fetchAds(phone)) ?? [];
  },

  async loadInInspectorAdsData(
    inspectorAds: InspectorAd[],
    phone: string,
    clean?: (failedId: string) => void,
    priority?: number,
    onProgress?: (completed: number, total: number) => void,
  ): Promise<AdLoadResult> {
    const total = inspectorAds.length;
    let completed = 0;
    onProgress?.(0, total);

    const results = await Promise.all(inspectorAds.map((ad) =>
      loadInspectorEscorteAd(phone, ad, priority ?? 100).finally(() => {
        completed++;
        onProgress?.(completed, total);
      })
    ));

    if (clean) {
      const notFoundCount = results.filter((r) => r === NOT_FOUND).length;
      for (let i = 0; i < notFoundCount; i++) {
        clean('');
      }
    }

    const inspectorErrors: string[] = [];
    for (let i = 0; i < results.length; i++) {
      if (results[i] === null) {
        const url = inspectorAds[i].urls.publi24.replace('/-/', '/titlu-sters/');
        inspectorErrors.push(`Eroare la încărcarea anunțului de la inspector-escorte: ${url}`);
      }
    }

    const resolvedUuids = results.filter((r): r is AdUuid => r !== null && r !== NOT_FOUND);
    const {ads, errors} = await adData.loadInAdsData(resolvedUuids, clean, priority);
    return {ads, errors: [...inspectorErrors, ...errors]};
  },

  async acquireEncryptedPhoneNumber(item: Element): Promise<string | undefined> {
    try {
      const adPage = await adData.loadInAdPage(item);
      return adPage.querySelector<HTMLInputElement>('[id="EncryptedPhone"]')?.value ?? undefined;
    } catch (error) {
      console.error("Failed to load ad page for encrypted phone number:", error);
      return undefined;
    }
  },

  async acquireSliderImages(item: Element): Promise<string[]> {
    try {
      const adPage = await adData.loadInAdPage(item);

      if (IS_MOBILE_VIEW) {
        const matches = adPage.body.innerHTML.match(/https:\/\/s3\.publi24\.ro\/[^.]+\.(?:jpg|webp|png)/g) ?? [];
        return [...new Set(matches)];
      }

      const galleryImages = Array.from(adPage.querySelectorAll<HTMLImageElement>('[id="detail-gallery"] img'))
        .map((img) => img.getAttribute('src')?.replace('/top/', '/extralarge/'))
        .filter((src): src is string => !!src);

      if (galleryImages.length) {
        return galleryImages;
      }

      return Array.from(adPage.querySelectorAll<HTMLImageElement>('.imgZone img'))
        .map((img) => img.getAttribute('src'))
        .filter((src): src is string => !!src);

    } catch (error) {
      console.error("Failed to acquire slider images:", error);
      return [];
    }
  },


  async loadInFirstAvailableAd(
    uuids: AdUuid[],
    phone: string,
    requirePhone: boolean = false,
    errors: string[] = [],
    signal?: AbortSignal,
  ): Promise<AdData | null> {
    if (!uuids || uuids.length === 0 || signal?.aborted) {
      return null;
    }

    const currentUuid = uuids.shift();
    if (!currentUuid) return null;

    // This is to prevent showing in case of favorites ads without phone number.
    // As in this case it cannot be removed from favorites.
    if (requirePhone && WWStorage.hasAdNoPhone(currentUuid.id)) {
      return adData.loadInFirstAvailableAd(uuids, phone, requirePhone, errors, signal);
    }

    const itemDataArray = await adData.loadInAdsData(
      [currentUuid],
      (failedUuid) => WWStorage.removePhoneAd(phone, failedUuid),
      undefined,
      undefined,
      signal,
    );
    errors.push(...itemDataArray.errors);

    if (!itemDataArray.ads || itemDataArray.ads.length === 0) {
      return adData.loadInFirstAvailableAd(uuids, phone, requirePhone, errors, signal);
    }

    return itemDataArray.ads[0];
  },

  async loadFavoritesData(
    onProgress?: (completed: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<FavoritesData> {
    const phones = WWStorage.getFavorites();
    const total = phones.length;
    let completed = 0;
    onProgress?.(0, total);
    const data: FavoritesData = {
      inLocation: [],
      notInLocation: [],
      noAds: [],
      errors: [],
    };

    let promises: Promise<void>[] = [];

    for (let phone of phones) {
      promises.push((async () => {
        try {
          if (signal?.aborted) {
            return;
          }

          const errors: string[] = [];
          const item = await adData.loadInFirstAvailableAd(WWStorage.getPhoneAds(phone), phone, true, errors, signal);
          if (signal?.aborted) {
            return;
          }

          if (errors.length > 0) {
            data.errors.push(...errors);
          }

          if (item) {
            if (item.isLocationDifferent) {
              data.notInLocation.push(item);
            } else {
              data.inLocation.push(item);
            }
          } else if (errors.length === 0) {
            data.noAds.push(phone);
          }
        } finally {
          completed++;
          onProgress?.(completed, total);
        }
      })());
    }

    await Promise.all(promises);

    const sorter = (a: AdData, b: AdData): number => b.timestamp - a.timestamp;
    data.inLocation = data.inLocation.sort(sorter);
    data.notInLocation = data.notInLocation.sort(sorter);

    return data;
  },
};

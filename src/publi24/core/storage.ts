import {WWBrowserStorage} from "./browserStorage";
import {IS_MOBILE_VIEW, IS_PROMOTER} from "../../common/globals";
import {dataCompression} from "./dataCompression";
import {ImageResult, ImageSearchError} from "./linksFilter";
import {storageMigrations} from "./storageMigrations";

export type Publi24StatusValue = 'safe' | 'dup_n_old' | 'dup_old' | 'dead';

export interface Publi24Status {
  status: Publi24StatusValue;
  city?: string;
}

export type Publi24StatusEntry = Publi24Status | null;

export interface AdUuid {
  id: string;
  url: string;
}

export interface AdItem {
  visibility?: boolean;
  phone?: string | null;
  noPhone?: boolean;
  duplicatesInOtherLoc?: string[] | null;
  duplicatesInOtherLocNotOld?: string[] | null;
  deadLinks?: string[] | null;
  phoneTime?: number;
  imagesTime?: number;
  lastSeen?: number;
  analyzedAt?: number;
  height?: any;
  weight?: any;
  age?: any;
  [key: string]: any;
}

export interface PhoneItem {
  hidden?: boolean;
  hideResetAt?: number;
  ads?: string[]; // Format: "id|url"
  adsOptimized?: string;
  hideReason?: string;
  height?: any;
  weight?: any;
  age?: any;
  firstSeen?: number;
  [key: string]: any;
}

interface WwStoreCache {
  item: Record<string, AdItem>;
  phone: Record<string, PhoneItem>;
  save: string[] | null;
}

function isImageSearchError(result: ImageResult | ImageSearchError): result is ImageSearchError {
  return typeof result === 'object'
    && !Array.isArray(result)
    && result.type === 'err';
}

function getAdPubli24StatusKey(id: string): string {
  return `ww:publi24_status:${id}`;
}

export interface AutoHideCriterias {
  maxAge?: boolean;
  maxAgeValue?: number;
  minHeight?: boolean;
  minHeightValue?: number;
  maxHeight?: boolean;
  maxHeightValue?: number;
  maxWeight?: boolean;
  maxWeightValue?: number;
  mature?: boolean;
  trans?: boolean;
  botox?: boolean;
  onlyTrips?: boolean;
  showWeb?: boolean;
  btsRisc?: boolean;
  party?: boolean;
}

const _WW_STORE_CACHE: WwStoreCache = {
  item: {},
  phone: {},
  save: null,
};

const _WW_CALLBACKS = {
  adChanged: {} as Record<string, Array<() => void>>,
  phoneChanged: {} as Record<string, Array<() => void>>,
  favsChanged: [] as Array<() => void>,
  settingsChanged: [] as Array<() => void>,
};

function parseAdUuid(uuid: string): AdUuid {
  const parts = uuid.split('|');
  return {
    id: parts[0],
    url: parts.length >= 2 ? dataCompression.decompressAdLink(parts[1]) : ''
  };
}

function serializeAdUuid(adUuid: AdUuid): string {
  return `${adUuid.id}|${dataCompression.compressAdLink(adUuid.url)}`;
}

function removeAdItem(id: string, phone?: string | null) {
  const upperId = id.toUpperCase();

  localStorage.removeItem(`ww2:${id}`);
  delete _WW_STORE_CACHE.item[upperId];

  if (phone) {
    WWStorage.removePhoneAd(phone, upperId);
  }
}

function removePhoneItem(phone: string) {
  if (!phone) {
    return;
  }

  localStorage.removeItem(`ww2:phone:${phone}`);
  delete _WW_STORE_CACHE.phone[phone];
}

export const WWStorage = {

  getAdItem(id: string): AdItem {
    const upperId = id.toUpperCase();
    if (_WW_STORE_CACHE.item[upperId]) {
      return _WW_STORE_CACHE.item[upperId];
    }

    const itemString = localStorage.getItem(`ww2:${upperId}`);
    const item: AdItem = itemString ? JSON.parse(itemString) : {};
    _WW_STORE_CACHE.item[upperId] = item;
    return item;
  },

  setAdProp(id: string, prop: string, value: any): void {
    const upperId = id.toUpperCase();
    const item = this.getAdItem(upperId);
    if (value === null || value === undefined) {
      delete item[prop];
    } else {
      item[prop] = value;
    }
    localStorage.setItem(`ww2:${upperId}`, JSON.stringify(item));
    _WW_STORE_CACHE.item[upperId] = { ...item };
    WWStorage.triggerAdChanged(id);
  },

  delAdProp(id: string, prop: string): void {
    const upperId = id.toUpperCase();
    const item = this.getAdItem(upperId);
    if (item.hasOwnProperty(prop)) {
      delete item[prop];
      localStorage.setItem(`ww2:${upperId}`, JSON.stringify(item));
      _WW_STORE_CACHE.item[upperId] = { ...item };
      WWStorage.triggerAdChanged(id);
    }
  },

  getAdProp<T = any>(id: string, prop: string): T | undefined {
    const upperId = id.toUpperCase();
    const item = this.getAdItem(upperId);
    return item[prop] as T | undefined;
  },

  setAdVisibility(id: string, visible: boolean): void {
    WWStorage.setAdProp(id, 'visibility', visible ? 1 : 0);
  },

  isAdVisible(id: string): boolean {
    const value = WWStorage.getAdProp<number | boolean>(id, 'visibility');
    return value !== false && value !== 0;
  },

  setAdHiddenReason(id: string, reason: string | null): void {
    WWStorage.setAdProp(id, 'hideReason', reason);
  },

  getAdHiddenReason(id: string): string | undefined {
    return WWStorage.getAdProp<string>(id, 'hideReason');
  },

  setAdHideResetAt(id: string, timestamp: number | null): void {
    WWStorage.setAdProp(id, 'hideResetAt', timestamp);
  },

  getAdHideResetAt(id: string): number | undefined {
    return WWStorage.getAdProp<number>(id, 'hideResetAt');
  },

  setAdPhone(id: string, phone: string, options: {url?: string; firstSeenAt?: number} = {}): void {
    const upperId = id.toUpperCase();
    const previousPhone = WWStorage.getAdPhone(upperId);
    const phoneChanged = previousPhone !== phone;
    const hasNoPhone = WWStorage.hasAdNoPhone(upperId);
    const phoneAds = WWStorage.getPhoneAds(phone);
    const hasPhoneAdsEntry = phoneAds.some(adUuid => adUuid.id.toUpperCase() === upperId);
    const needsPhoneAdsEntry = !hasPhoneAdsEntry && !!options.url;
    const needsFirstSeen = !WWStorage.getPhoneProp<number>(phone, 'firstSeen');

    if (!phoneChanged && !hasNoPhone && !needsPhoneAdsEntry && !needsFirstSeen) {
      return;
    }

    if (phoneChanged) {
      WWStorage.setAdProp(upperId, 'phone', phone);
    }

    if (hasNoPhone) {
      WWStorage.delAdProp(upperId, 'noPhone');
    }

    if (needsPhoneAdsEntry) {
      phoneAds.push({id: upperId, url: options.url!});
      WWStorage.setPhoneProp(phone, 'ads', phoneAds.map(adUuid => serializeAdUuid(adUuid)));
    }

    if (phoneChanged && previousPhone) {
      WWStorage.removePhoneAd(previousPhone, upperId);
    }

    if (needsFirstSeen) {
      WWStorage.setPhoneProp(phone, 'firstSeen', options.firstSeenAt ?? Date.now());
    }
  },

  getAdPhone(id: string): string | null | undefined {
    return WWStorage.getAdProp<string | null>(id, 'phone');
  },

  setAdNoPhone(id: string, value: boolean = true): void {
    WWStorage.setAdProp(id, 'noPhone', value ? 1 : 0);
  },

  hasAdNoPhone(id: string): boolean {
    const value = WWStorage.getAdProp<number | boolean>(id, 'noPhone');
    return value === true || value === 1;
  },

  setInvestigatedTime(id: string, timestamp: number): void {
    WWStorage.setAdProp(id, 'phoneTime', timestamp);
  },

  setSeenTime(id: string, timestamp: number): void {
    WWStorage.setAdProp(id, 'lastSeen', timestamp);
  },

  getSeenTime(id: string): number | undefined {
    return WWStorage.getAdProp(id, 'lastSeen');
  },

  setAnalyzedTime(id: string, timestamp: number): void {
    WWStorage.setAdProp(id, 'analyzedAt', timestamp);
  },

  getAnalyzedAt(id: string): number | undefined {
    return WWStorage.getAdProp(id, 'analyzedAt');
  },

  getInvestigatedTime(id: string): number | undefined {
    return WWStorage.getAdProp<number>(id, 'phoneTime');
  },

  setAdImagesInvestigatedTime(id: string, timestamp: number): void {
    WWStorage.setAdProp(id, 'imagesTime', timestamp);
  },

  getAdImagesInvestigatedTime(id: string): number | undefined {
    return WWStorage.getAdProp<number>(id, 'imagesTime');
  },

  getAdHeight(id: string): any {
    return WWStorage.getAdProp(id, 'height');
  },

  getAdWeight(id: string): any {
    return WWStorage.getAdProp(id, 'weight');
  },

  getAdAge(id: string): any {
    return WWStorage.getAdProp(id, 'age');
  },

  async getAdSearchResults(id: string): Promise<{
    search?: string[];
    images?: ImageResult[];
    imageSearchErrors?: ImageSearchError[];
    publi24Statuses?: Publi24StatusEntry[];
  }> {
    const statusKey = getAdPubli24StatusKey(id);

    return WWBrowserStorage.get([`ww:search_results:${id}`, `ww:image_results:${id}`, statusKey])
      .then((results) => {
        const imageResults = results[`ww:image_results:${id}`] as Array<ImageResult | ImageSearchError> | undefined;
        const images = imageResults?.filter((result): result is ImageResult => !isImageSearchError(result));
        const imageSearchErrors = imageResults?.filter(isImageSearchError);
        const publi24Statuses = results[statusKey] as Publi24StatusEntry[] | undefined;

        return {
          search: results[`ww:search_results:${id}`],
          images,
          imageSearchErrors,
          publi24Statuses: Array.isArray(publi24Statuses) ? publi24Statuses : undefined,
        };
      })
  },

  async setAdPubli24Statuses(id: string, statuses: Publi24StatusEntry[]): Promise<void> {
    await WWBrowserStorage.set(getAdPubli24StatusKey(id), statuses);
    WWStorage.triggerAdChanged(id);
  },

  async clearAdPubli24Statuses(id: string): Promise<void> {
    await WWBrowserStorage.set(getAdPubli24StatusKey(id), null);
    WWStorage.triggerAdChanged(id);
  },

  getPhoneItem(phone: string): PhoneItem {
    if (_WW_STORE_CACHE.phone[phone]) {
      return _WW_STORE_CACHE.phone[phone];
    }

    const itemString = localStorage.getItem(`ww2:phone:${phone}`);
    const item: PhoneItem = itemString ? JSON.parse(itemString) : {};
    _WW_STORE_CACHE.phone[phone] = item;
    return item;
  },

  setPhoneProp(phone: string, prop: string, value: any): void {
    const item = this.getPhoneItem(phone);
    if (value === null || value === undefined) {
      delete item[prop];
    } else {
      item[prop] = value;
    }
    localStorage.setItem(`ww2:phone:${phone}`, JSON.stringify(item));
    _WW_STORE_CACHE.phone[phone] = { ...item };
    WWStorage.triggerPhoneChanged(phone);
  },

  getPhoneProp<T = any>(phone: string, prop: string): T | undefined {
    const item = this.getPhoneItem(phone);
    return item[prop] as T | undefined;
  },

  setPhoneHidden(phone: string, h: boolean = true): void {
    WWStorage.setPhoneProp(phone, 'hidden', h ? 1 : 0);
    if (!h) {
      WWStorage.setPhoneProp(phone, 'hideResetAt', null);
      WWStorage.setPhoneProp(phone, 'hideReason', null);
    }
  },

  isPhoneHidden(phone: string): boolean {
    const value = WWStorage.getPhoneProp<number | boolean>(phone, 'hidden');
    return value === true || value === 1;
  },

  getPhoneHideResetAt(phone: string): number | undefined {
    return WWStorage.getPhoneProp<number>(phone, 'hideResetAt');
  },

  setPhoneHideResetAt(phone: string, timestamp: number | null): void {
    WWStorage.setPhoneProp(phone, 'hideResetAt', timestamp);
  },

  getPhoneAds(phone: string): AdUuid[] {
    const ads = WWStorage.getPhoneProp<string[] | string>(phone, 'ads');
    if (typeof ads === 'string') {
      return [];
    }
    const adsArray = Array.isArray(ads) ? [...ads] : [];
    return adsArray.map(uuidStr => parseAdUuid(uuidStr));
  },

  removePhoneAd(phone: string, uuidOrId: string | AdUuid): void {
    if (!phone || !uuidOrId) {
      return;
    }

    const id = (typeof uuidOrId === 'string' ? uuidOrId : uuidOrId.id).toUpperCase();

    const ads = WWStorage.getPhoneAds(phone);
    const initialLength = ads.length;
    const filteredAds = ads.filter(adUuid => adUuid.id.toUpperCase() !== id);

    if (filteredAds.length < initialLength) {
      WWStorage.setPhoneProp(phone, 'ads', filteredAds.map(adUuid => serializeAdUuid(adUuid)));
    }
  },

  setPhoneAdFirst(phone: string, uuid: AdUuid): void {
    if (!phone || !uuid) {
      return;
    }
    const ads = WWStorage.getPhoneAds(phone);
    const index = ads.findIndex(adUuid => adUuid.id === uuid.id);
    if (index > 0) {
      ads.splice(index, 1);
      ads.unshift(uuid);
      WWStorage.setPhoneProp(phone, 'ads', ads.map(adUuid => serializeAdUuid(adUuid)));
    } else if (index === -1) {
      ads.unshift(uuid);
      WWStorage.setPhoneProp(phone, 'ads', ads.map(adUuid => serializeAdUuid(adUuid)));
    }
  },

  getLastTimeAdsOptimized(phone: string): number {
    const timeString = WWStorage.getPhoneProp<string>(phone, 'adsOptimized');
    return timeString ? +timeString : 0;
  },

  setOptimizedAdsNow(phone: string): void {
    WWStorage.setPhoneProp(phone, 'adsOptimized', String(Date.now()));
  },

  setPhoneHiddenReason(phone: string, reason: string): void {
    WWStorage.setPhoneProp(phone, 'hideReason', reason);
  },

  getPhoneHiddenReason(phone: string): string | undefined {
    return WWStorage.getPhoneProp<string>(phone, 'hideReason');
  },

  getPhoneHeight(phone: string): any {
    return WWStorage.getPhoneProp(phone, 'height');
  },

  getPhoneWeight(phone: string): any {
    return WWStorage.getPhoneProp(phone, 'weight');
  },

  getPhoneAge(phone: string): any {
    return WWStorage.getPhoneProp(phone, 'age');
  },

  getPhoneFirstSeen(phone: string): number {
    const firstSeen = WWStorage.getPhoneProp<number>(phone, 'firstSeen');
    if (!firstSeen) {
      const now = Date.now();
      WWStorage.setPhoneProp(phone, 'firstSeen', now);
      return now;
    }
    return firstSeen;
  },

  getFavorites(): string[] {
    if (_WW_STORE_CACHE.save) {
      return [..._WW_STORE_CACHE.save]; // Return a copy
    }
    const saveString = localStorage.getItem('ww:favs');
    const save: string[] = saveString ? JSON.parse(saveString) : [];
    _WW_STORE_CACHE.save = save;
    return [...save]; // Return a copy
  },

  clearFavorites(): void {
    const temp = [...(_WW_STORE_CACHE.save || [])];

    localStorage.removeItem('ww:favs');
    _WW_STORE_CACHE.save = null;

    temp.forEach((phone) => WWStorage.triggerPhoneChanged(phone))
    WWStorage.triggerFavsChanged();
  },

  toggleFavorite(phone: string | undefined, forceAdd: boolean = false): void {
    if (!phone || phone == '') {
      return;
    }

    let items = WWStorage.getFavorites();
    const isFavorite = items.includes(phone);

    if (!forceAdd && isFavorite) {
      items = items.filter(it => it !== phone);
    } else if (!isFavorite) {
      items.push(phone);
    } else {
      return;
    }

    localStorage.setItem('ww:favs', JSON.stringify(items));
    _WW_STORE_CACHE.save = items;

    WWStorage.triggerPhoneChanged(phone);
    WWStorage.triggerFavsChanged();
  },

  isFavorite(phone: string): boolean {
    return WWStorage.getFavorites().includes(phone);
  },

  setFocusMode(enabled: boolean): void {
    localStorage.setItem('ww:focus_mode', enabled ? 'true' : 'false');
  },

  isFocusMode(): boolean {
    return localStorage.getItem('ww:focus_mode') === 'true';
  },

  setAdDeduplication(enabled: boolean): void {
    localStorage.setItem('ww:ad_deduplication', enabled ? 'true' : 'false');
  },

  isAdDeduplicationEnabled(): boolean {
    return localStorage.getItem('ww:ad_deduplication') === 'true';
  },

  setCompactMode(enabled: boolean): void {
    localStorage.setItem('ww:compact-mode', enabled ? 'true' : 'false');
  },

  isCompactMode(): boolean {
    return localStorage.getItem('ww:compact-mode') === 'true';
  },

  setAutoHideEnabled(enabled: boolean): void {
    localStorage.setItem('ww:auto-hide', enabled ? 'true' : 'false');
  },

  isAutoHideEnabled(): boolean {
    return localStorage.getItem('ww:auto-hide') === 'true';
  },

  setNextOnlyVisibleEnabled(enabled: boolean): void {
    localStorage.setItem('ww:next-only-visible', enabled ? 'true' : 'false');
  },

  isNextOnlyVisibleEnabled(): boolean {
    return localStorage.getItem('ww:next-only-visible') === 'true';
  },

  setAutoHideCriteria(criteria: keyof AutoHideCriterias, enabled?: boolean, value?: number | string): void {
    const current = WWStorage.getAutoHideCriterias();
    if (enabled !== undefined) {
      (current[criteria] as any) = enabled;
    }
    if (value !== undefined) {
      // @ts-ignore
      (current[criteria + 'Value'] as any) = value;
    }
    localStorage.setItem('ww:auto-hide:criteria', JSON.stringify(current));
  },

  isAutoHideCriteriaEnabled(criteria: keyof AutoHideCriterias): boolean {
    return !!WWStorage.getAutoHideCriterias()[criteria];
  },

  getAutoHideCriterias(): AutoHideCriterias {
    const criteriaString = localStorage.getItem('ww:auto-hide:criteria');
    return criteriaString ? JSON.parse(criteriaString) : {};
  },

  hasBeenShownInfo(): boolean {
    return localStorage.getItem('ww:info-shown') === 'true';
  },

  setHasBeenShownInfo(): void {
    localStorage.setItem('ww:info-shown', 'true');
  },

  setShownMessage(name: string): void {
    localStorage.setItem('ww:shown-message', name);
  },

  hasShownMessage(name: string): boolean {
    return localStorage.getItem('ww:shown-message') === name;
  },

  setFindNextVisibleAd(value: boolean = true) {
    localStorage.setItem('ww:find-next', value ? 'true' : 'false');
  },
  isFindNextVisibleAd() {
    return localStorage.getItem('ww:find-next') == 'true';
  },

  setDefaultManualHideReasonEnabled(enabled: boolean): void {
    localStorage.setItem('ww:default-manual-hide-reason-enabled', enabled ? 'true' : 'false');
  },

  isDefaultManualHideReasonEnabled(): boolean {
    return localStorage.getItem('ww:default-manual-hide-reason-enabled') === 'true';
  },

  setDefaultManualHideReason(reason: string): void {
    localStorage.setItem('ww:default-manual-hide-reason', reason);
  },

  getDefaultManualHideReason(): string {
    return localStorage.getItem('ww:default-manual-hide-reason') || 'aspect';
  },

  getExcludedCities(): string[] {
    const value = localStorage.getItem('ww:excluded-cities');
    if (!value) {
      return [];
    }

    const cities: unknown = JSON.parse(value);
    return Array.isArray(cities) && cities.every((city) => typeof city === 'string')
      ? cities
      : [];
  },

  setExcludedCities(cities: string[]): void {
    localStorage.setItem('ww:excluded-cities', JSON.stringify([...new Set(cities)]));
  },

  setWhatsappMessageEnabled(enabled: boolean): void {
    localStorage.setItem('ww:whatsapp-message-enabled', enabled ? 'true' : 'false');
    WWStorage.triggerSettingsChanged();
  },

  isWhatsappMessageEnabled(): boolean {
    return localStorage.getItem('ww:whatsapp-message-enabled') === 'true';
  },

  setWhatsappMessageRandomizationEnabled(enabled: boolean): void {
    localStorage.setItem('ww:whatsapp-message-randomization-enabled', enabled ? 'true' : 'false');
    WWStorage.triggerSettingsChanged();
  },

  isWhatsappMessageRandomizationEnabled(): boolean {
    return localStorage.getItem('ww:whatsapp-message-randomization-enabled') !== 'false';
  },

  setWhatsappMessage(message: string): void {
    localStorage.setItem('ww:whatsapp-message', message);
    WWStorage.triggerSettingsChanged();
  },

  getWhatsappMessage(): string {
    return localStorage.getItem('ww:whatsapp-message') || '';
  },

  setManualPhoneSearchEnabled(enabled: boolean): void {
    localStorage.setItem('ww:manual-phone-search-enabled', enabled ? 'true' : 'false');
  },

  isManualPhoneSearchEnabled(): boolean {
    return localStorage.getItem('ww:manual-phone-search-enabled') === 'true';
  },

  setManualImageSearchEnabled(enabled: boolean): void {
    localStorage.setItem('ww:manual-image-search-enabled', enabled ? 'true' : 'false');
  },

  isManualImageSearchEnabled(): boolean {
    return [(IS_MOBILE_VIEW || IS_PROMOTER) ? '' : null, 'true'].includes(localStorage.getItem('ww:manual-image-search-enabled'));
  },

  getVersion(): string | null {
    return localStorage.getItem('ww:storage:version');
  },

  getAnalytics(): { phoneSearchCount: number; imageSearchCount: number; lastChecked: number | null } {
    try {
      const raw = localStorage.getItem('ww:analytics');
      if (raw) return JSON.parse(raw);
    } catch (e) {
      // fall through to default
    }
    return { phoneSearchCount: 0, imageSearchCount: 0, lastChecked: null };
  },

  setAnalytics(data: { phoneSearchCount: number; imageSearchCount: number; lastChecked: number | null }): void {
    localStorage.setItem('ww:analytics', JSON.stringify(data));
  },

  incrementPhoneSearchClickCount(): void {
    const analytics = WWStorage.getAnalytics();
    WWStorage.setAnalytics({ ...analytics, phoneSearchCount: analytics.phoneSearchCount + 1 });
  },

  incrementImageSearchClickCount(): void {
    const analytics = WWStorage.getAnalytics();
    WWStorage.setAnalytics({ ...analytics, imageSearchCount: analytics.imageSearchCount + 1 });
  },

  getVersionSeen(): string | null {
    return localStorage.getItem('ww:version-seen');
  },

  setVersionSeen(version: string): void {
    localStorage.setItem('ww:version-seen', version);
  },

  isGlobalButtonsCollapsed(): boolean {
    return localStorage.getItem('ww:global-buttons-collapsed') === 'true';
  },

  setGlobalButtonsCollapsed(collapsed: boolean): void {
    localStorage.setItem('ww:global-buttons-collapsed', collapsed ? 'true' : 'false');
  },

  setAdTutorial(id: string, enabled: boolean): void {
    WWStorage.setAdProp(id, 'tutorial', enabled);
  },

  isAdTutorial(id: string): boolean {
    return WWStorage.getAdProp<boolean>(id, 'tutorial') === true;
  },

  onAdChanged(id: string, callback: () => void) {
    _WW_CALLBACKS.adChanged[id] = _WW_CALLBACKS.adChanged[id] || [];
    _WW_CALLBACKS.adChanged[id].push(callback);
  },

  removeOnAdChanged(id: string, callback: () => void) {
    _WW_CALLBACKS.adChanged[id] = _WW_CALLBACKS.adChanged[id].filter(c => c !== callback);
  },

  triggerAdChanged(id: string) {
    (_WW_CALLBACKS.adChanged[id] || []).forEach(callback => callback());
  },

  onFavsChanged(callback: () => void) {
    _WW_CALLBACKS.favsChanged.push(callback);
  },

  removeOnFavsChanged(callback: () => void) {
    _WW_CALLBACKS.favsChanged = _WW_CALLBACKS.favsChanged.filter(c => c !== callback);
  },

  triggerFavsChanged() {
    _WW_CALLBACKS.favsChanged.forEach(callback => callback());
  },

  onPhoneChanged(phone: string | undefined, callback: () => void) {
    if (!phone || phone === '') {
      return;
    }

    _WW_CALLBACKS.phoneChanged[phone] = _WW_CALLBACKS.phoneChanged[phone] || [];
    _WW_CALLBACKS.phoneChanged[phone].push(callback);
  },

  removeOnPhoneChanged(phone: string | undefined, callback: () => void) {
    if (!phone || phone === '') {
      return;
    }

    _WW_CALLBACKS.phoneChanged[phone] = _WW_CALLBACKS.phoneChanged[phone].filter(c => c !== callback);
  },

  triggerPhoneChanged(phone: string) {
    (_WW_CALLBACKS.phoneChanged[phone] || []).forEach(callback => callback());
  },

  onSettingsChanged(callback: () => void) {
    _WW_CALLBACKS.settingsChanged.push(callback);
  },

  removeOnSettingsChanged(callback: () => void) {
    _WW_CALLBACKS.settingsChanged = _WW_CALLBACKS.settingsChanged.filter(c => c !== callback);
  },

  triggerSettingsChanged() {
    _WW_CALLBACKS.settingsChanged.forEach(callback => callback());
  },

  exportData(): Record<string, string> {
    const allItems: Record<string, string> = { ...localStorage };
    Object.keys(allItems).forEach(key => {
      if (!key.match(/^ww2?:/)) {
        delete allItems[key];
      }
    });
    return allItems;
  },

  async cleanupStale(retentionMonths: number = 12): Promise<void> {
    const thresholdDate = new Date();
    thresholdDate.setMonth(thresholdDate.getMonth() - retentionMonths);
    const threshold = thresholdDate.getTime();
    const allItems: Record<string, string> = { ...localStorage };
    let removedCount = 0;

    Object.entries(allItems).forEach(([key, value]) => {
      if (!key.match(/^ww2:[^:]+$/)) {
        return;
      }

      const adItem: AdItem = JSON.parse(value);
      if (!adItem.lastSeen || adItem.lastSeen < threshold) {
        const phone = adItem.phone;
        const adId = key.replace(/^ww2:/, '');
        removeAdItem(adId, phone);
        delete _WW_STORE_CACHE.item[adId.toUpperCase()];
        removedCount++;
      }
    });

    if (removedCount > 0) {
      console.log(`Cleaned up ${removedCount} stale Publi24 ads from storage`);
    }

    const liveAdIds = new Set<string>();
    const remainingItems: Record<string, string> = { ...localStorage };
    Object.keys(remainingItems).forEach((key) => {
      const match = key.match(/^ww2:([^:]+)$/);
      if (match) {
        liveAdIds.add(match[1].toUpperCase());
      }
    });

    let orphanedPhoneReferencesRemoved = 0;
    let orphanedPhonesRemoved = 0;
    const favoritePhones = new Set(WWStorage.getFavorites());
    Object.entries(remainingItems).forEach(([key, value]) => {
      const match = key.match(/^ww2:phone:(.+)$/);
      if (!match) {
        return;
      }

      const phone = match[1];
      if (favoritePhones.has(phone)) {
        return;
      }

      const phoneItem: PhoneItem = JSON.parse(value);
      const ads = Array.isArray(phoneItem.ads) ? phoneItem.ads : [];

      if (ads.length === 0) {
        removePhoneItem(phone);
        orphanedPhonesRemoved++;
        return;
      }

      const retainedAds = ads.filter((adEntry) => {
        const adId = adEntry.split('|')[0].toUpperCase();
        return liveAdIds.has(adId);
      });

      const removedReferences = ads.length - retainedAds.length;
      if (removedReferences === 0) {
        return;
      }

      if (retainedAds.length === 0) {
        removePhoneItem(phone);
        orphanedPhoneReferencesRemoved += removedReferences;
        orphanedPhonesRemoved++;
        return;
      }

      phoneItem.ads = retainedAds;
      localStorage.setItem(key, JSON.stringify(phoneItem));
      delete _WW_STORE_CACHE.phone[phone];
      orphanedPhoneReferencesRemoved += removedReferences;
    });

    if (orphanedPhoneReferencesRemoved > 0) {
      console.log(`Cleaned up ${orphanedPhoneReferencesRemoved} orphaned Publi24 phone ad references`);
    }

    if (orphanedPhonesRemoved > 0) {
      console.log(`Cleaned up ${orphanedPhonesRemoved} orphaned Publi24 phones from storage`);
    }
  },

  async importData(data: Record<string, string>) {
    Object.entries(data).forEach(([key, data]) => {
      if (key.match(/^ww2?:/)) {
        localStorage.setItem(key, data);
      }
    });
    await WWStorage.upgrade();
  },

  async upgrade(): Promise<void> {
    await storageMigrations.upgrade(WWStorage);

    _WW_STORE_CACHE.item = {};
    _WW_STORE_CACHE.phone = {};
    _WW_STORE_CACHE.save = null;
  }
};

WWBrowserStorage.listen((changes) => {
  Object.keys(changes).forEach(key => {
    let match: any;

    if ((match = key.match(/^ww:(search_results|image_results|publi24_status):([^:]+)$/))) {
      WWStorage.triggerAdChanged(match[2]);
    }
  })
});

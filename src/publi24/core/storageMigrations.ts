import type {AdItem, AdUuid, PhoneItem, Publi24StatusEntry} from "./storage";
import type {ImageResult, ImageSearchError} from "./linksFilter";
import {WWBrowserStorage} from "./browserStorage";
import {browserApi} from "../../common/globals";
import {dataCompression} from "./dataCompression";
import {linksFilter} from "./linksFilter";

interface StorageMigrationApi {
  getVersion(): string | null;
  setAdVisibility(id: string, visible: boolean): void;
  setPhoneHidden(phone: string, hidden?: boolean): void;
  setAdNoPhone(id: string, value?: boolean): void;
  setPhoneHiddenReason(phone: string, reason: string): void;
  toggleFavorite(phone: string | undefined, forceAdd?: boolean): void;
  getFavorites(): string[];
  getPhoneAds(phone: string): AdUuid[];
  getAdPhone(id: string): string | null | undefined;
}

function getAdPubli24StatusKey(id: string): string {
  return `ww:publi24_status:${id}`;
}

function isImageSearchError(result: ImageResult | ImageSearchError): result is ImageSearchError {
  return typeof result === 'object'
    && !Array.isArray(result)
    && result.type === 'err';
}

function serializeAdUuid(adUuid: AdUuid): string {
  return `${adUuid.id}|${dataCompression.compressAdLink(adUuid.url)}`;
}

function removePhoneItem(phone: string): void {
  if (!phone) {
    return;
  }

  localStorage.removeItem(`ww2:phone:${phone}`);
}

type MigrationFunction = () => void | Promise<void>;

export const storageMigrations = {
  currentVersion: 11,

  async upgrade(storage: StorageMigrationApi): Promise<boolean> {
    const version = storage.getVersion();
    const parsedVersion = version ? parseInt(version, 10) : storageMigrations.currentVersion;

    if (parsedVersion >= storageMigrations.currentVersion) {
      console.log(`WWStorage is up to date (v${storageMigrations.currentVersion}).`);
      return false;
    }

    const migrations: Record<number, MigrationFunction> = {
      // --- MIGRATION from v1 to v2 ---
      1: () => {
        console.log("Running migration v1 -> v2");
        const allItems: Record<string, string> = { ...localStorage };

        Object.entries(allItems).forEach(([key, value]) => {
          let match: RegExpMatchArray | null;
          try {
            if ((match = key.match(/^ww:visibility:([^:]+)$/))) {
              storage.setAdVisibility(match[1], value !== 'false');
            } else if ((match = key.match(/^ww:phone:([^:]+)$/))) {
              const adId = match[1].toUpperCase();
              const phone = value.trim();
              const adItem: AdItem = JSON.parse(localStorage.getItem(`ww2:${adId}`) || '{}');
              adItem.phone = phone;
              delete adItem.noPhone;
              localStorage.setItem(`ww2:${adId}`, JSON.stringify(adItem));

              const phoneItem: PhoneItem = JSON.parse(localStorage.getItem(`ww2:phone:${phone}`) || '{}');
              if (!phoneItem.firstSeen) {
                phoneItem.firstSeen = Date.now();
                localStorage.setItem(`ww2:phone:${phone}`, JSON.stringify(phoneItem));
              }
            } else if ((match = key.match(/^ww:phone:([^:]+):visible$/))) {
              storage.setPhoneHidden(match[1].trim(), value === 'false');
            } else if ((match = key.match(/^ww:no_phone:([^:]+)$/))) {
              storage.setAdNoPhone(match[1].trim(), true);
            }
            if (match) {
              localStorage.removeItem(match[0]);
            }
          } catch (e) {
            console.error(`Migration v1 error processing key ${key}:`, e);
          }
        });
      },

      // --- MIGRATION from v2 to v3 ---
      2: () => {
        console.log("Running migration v2 -> v3");
        const allItems: Record<string, string> = { ...localStorage };

        Object.entries(allItems).forEach(([key, value]) => {
          let match: RegExpMatchArray | null;
          try {
            if ((match = key.match(/^ww2:hidden-phones$/))) {
              const phones: string[] = JSON.parse(value);
              phones.forEach((phone) => storage.setPhoneHidden(phone, true));
            } else if ((match = key.match(/^ww2:phone-ads:([^:]+)$/))) {
              const phone = match[1];
              const adsArray: string[] = JSON.parse(value);
              const phoneItem: PhoneItem = JSON.parse(localStorage.getItem(`ww2:phone:${phone}`) || '{}');
              const ads = Array.isArray(phoneItem.ads) ? phoneItem.ads : [];

              adsArray.forEach(adString => {
                const parts = adString.split('|');
                const id = parts[0];
                const url = parts.slice(1).join('|');
                if (id && url && !ads.some(entry => entry.split('|')[0] === id)) {
                  ads.push(serializeAdUuid({id, url}));
                }
              });

              if (ads.length) {
                phoneItem.ads = ads;
                localStorage.setItem(`ww2:phone:${phone}`, JSON.stringify(phoneItem));
              }
            } else if ((match = key.match(/^ww2:phone-h-reason:([^:]+)$/))) {
              storage.setPhoneHiddenReason(match[1], value);
            }
            if (match) {
              localStorage.removeItem(match[0]);
            }
          } catch (e) {
            console.error(`Migration v2 error processing key ${key}:`, e);
          }
        });
      },

      // --- MIGRATION from v3 to v4 ---
      3: () => {
        console.log("Running migration v3 -> v4");
        const favsString = localStorage.getItem('ww:temp_save');
        if (favsString) {
          const favs: string[] = JSON.parse(favsString);
          favs.forEach(f => {
            try {
              const id = f.split('|')[0];
              const phone = storage.getAdPhone(id);
              if (phone) {
                storage.toggleFavorite(phone, true);
              }
            } catch (e) {
              console.error(`Migration v3 error processing favorite entry ${f}:`, e);
            }
          });
          localStorage.removeItem('ww:temp_save');
        }
      },

      // --- MIGRATION from v4 to v5 ---
      4: () => {
        console.log("Running migration v4 -> v5");
        const favs = storage.getFavorites();
        favs.forEach(fav => {
          const ads = storage.getPhoneAds(fav);
          const first = ads[0];
          if (first) {
            const firstPhone = storage.getAdPhone(first.id);
            if (!firstPhone) {
              storage.toggleFavorite(fav);
            } else if (firstPhone !== fav) {
              storage.toggleFavorite(fav);
              storage.toggleFavorite(firstPhone, true);
            }
          }
        })
      },

      // --- MIGRATION from v5 to v6 ---
      5: () => {
        console.log("Running migration v5 -> v6");
        const allItems: Record<string, string> = { ...localStorage };

        Object.entries(allItems).forEach(([key, value]) => {
          try {
            if (key.match(/^ww2:phone:/)) {
              const phoneItem: PhoneItem = JSON.parse(value);
              if (phoneItem.ads && Array.isArray(phoneItem.ads)) {
                let modified = false;
                phoneItem.ads = phoneItem.ads.map(adEntry => {
                  const parts = adEntry.split('|');
                  if (parts.length >= 2 && parts[1].startsWith('http')) {
                    modified = true;
                    return `${parts[0]}|${dataCompression.compressAdLink(parts[1])}`;
                  }
                  return adEntry;
                });
                if (modified) {
                  localStorage.setItem(key, JSON.stringify(phoneItem));
                }
              }
            } else if (key.match(/^ww2:[^:]+$/)) {
              const adItem: AdItem = JSON.parse(value);
              let modified = false;

              if (adItem.duplicatesInOtherLoc && Array.isArray(adItem.duplicatesInOtherLoc)) {
                adItem.duplicatesInOtherLoc = adItem.duplicatesInOtherLoc.map(link => {
                  if (link.startsWith('http')) {
                    modified = true;
                    return dataCompression.compressAdLink(link);
                  }
                  return link;
                });
              }

              if (adItem.duplicatesInOtherLocNotOld && Array.isArray(adItem.duplicatesInOtherLocNotOld)) {
                adItem.duplicatesInOtherLocNotOld = adItem.duplicatesInOtherLocNotOld.map(link => {
                  if (link.startsWith('http')) {
                    modified = true;
                    return dataCompression.compressAdLink(link);
                  }
                  return link;
                });
              }

              if (adItem.deadLinks && Array.isArray(adItem.deadLinks)) {
                adItem.deadLinks = adItem.deadLinks.map(link => {
                  if (link.startsWith('http')) {
                    modified = true;
                    return dataCompression.compressAdLink(link);
                  }
                  return link;
                });
              }

              if (modified) {
                localStorage.setItem(key, JSON.stringify(adItem));
              }
            }
          } catch (e) {
            console.error(`Migration v5 error processing key ${key}:`, e);
          }
        });

        console.log("Migration v5 -> v6 complete: All links compressed");
      },

      // --- MIGRATION from v6 to v7 ---
      6: () => {
        console.log("Running migration v6 -> v7");
        const allItems: Record<string, string> = { ...localStorage };
        let cleanedCount = 0;

        Object.entries(allItems).forEach(([key, value]) => {
          try {
            if (key.match(/^ww2:(phone:|[^:]+$)/)) {
              const item = JSON.parse(value);
              let modified = false;

              Object.keys(item).forEach(prop => {
                if (item[prop] === null || item[prop] === undefined) {
                  delete item[prop];
                  modified = true;
                } else if (key.match(/^ww2:[^:]+$/) && (prop === 'visibility' || prop === 'noPhone') && typeof item[prop] === 'boolean') {
                  item[prop] = item[prop] ? 1 : 0;
                  modified = true;
                } else if (key.match(/^ww2:phone:/) && prop === 'hidden' && typeof item[prop] === 'boolean') {
                  item[prop] = item[prop] ? 1 : 0;
                  modified = true;
                }
              });

              if (modified) {
                localStorage.setItem(key, JSON.stringify(item));
                cleanedCount++;
              }
            }
          } catch (e) {
            console.error(`Migration v6 error processing key ${key}:`, e);
          }
        });

        console.log(`Migration v6 -> v7 complete: Removed null properties and converted booleans from ${cleanedCount} items`);
      },

      // --- MIGRATION from v7 to v8 ---
      7: () => {
        console.log("Running migration v7 -> v8");
        const oldKeys = [
          'ww:analytics-sent-version',
          'ww:analytics-last-checked',
        ];
        oldKeys.forEach(key => localStorage.removeItem(key));
        console.log("Migration v7 -> v8 complete: Removed legacy analytics keys");
      },

      // --- MIGRATION from v8 to v9 ---
      8: () => {
        console.log("Running migration v8 -> v9");
        const allItems: Record<string, string> = { ...localStorage };
        let removedCount = 0;

        Object.entries(allItems).forEach(([key, value]) => {
          if (!key.match(/^ww2:phone:(.+)$/)) {
            return;
          }
          try {
            const phoneItem: PhoneItem = JSON.parse(value);
            if (!phoneItem.ads || !Array.isArray(phoneItem.ads) || phoneItem.ads.length === 0) {
              const phone = key.replace(/^ww2:phone:/, '');
              removePhoneItem(phone);
              removedCount++;
            }
          } catch (e) {
            console.error(`Migration v8 error processing key ${key}:`, e);
          }
        });

        console.log(`Migration v8 -> v9 complete: Removed ${removedCount} orphaned phone items with no ads`);
      },

      // --- MIGRATION from v9 to v10 ---
      9: async () => {
        console.log("Running migration v9 -> v10");
        const browserData = await browserApi.storage.local.get(null) as Record<string, any>;
        const imageResultKeys = Object.keys(browserData).filter(key => /^ww:image_results:/.test(key));
        let migratedCount = 0;

        await Promise.all(imageResultKeys.map(async (key) => {
          const id = key.replace(/^ww:image_results:/, '');
          const imageResults = browserData[key] as Array<ImageResult | ImageSearchError> | undefined;

          if (!Array.isArray(imageResults)) {
            return;
          }

          const statusKey = getAdPubli24StatusKey(id);

          if (browserData[statusKey] !== undefined) {
            return;
          }

          const adItemKey = `ww2:${id}`;
          const adItemRaw = localStorage.getItem(adItemKey);
          let adItem: AdItem = {};

          if (adItemRaw) {
            try {
              adItem = JSON.parse(adItemRaw);
            } catch (error) {
              console.error(`Migration v9 error parsing ${adItemKey}:`, error);
            }
          }

          const duplicates = adItem.duplicatesInOtherLoc || [];
          const notOldDuplicates = adItem.duplicatesInOtherLocNotOld || [];
          const deadLinks = adItem.deadLinks || [];
          const statuses: Publi24StatusEntry[] = [];

          for (const result of imageResults) {
            if (isImageSearchError(result) || !linksFilter.isPubli24Result(result)) {
              continue;
            }

            if (Array.isArray(result)) {
              statuses.push(null);
              continue;
            }

            if (!linksFilter.isPubli24AdLink(result)) {
              statuses.push({ status: 'dead' });
              continue;
            }

            const compressedLink = dataCompression.compressAdLink(result);

            if (deadLinks.includes(compressedLink)) {
              statuses.push({ status: 'dead' });
            } else if (notOldDuplicates.includes(compressedLink)) {
              // The legacy not-old list was populated for older duplicates,
              // so it maps to the suspicious status.
              statuses.push({ status: 'dup_old' });
            } else if (duplicates.includes(compressedLink)) {
              statuses.push({ status: 'dup_n_old' });
            } else {
              statuses.push({ status: 'safe' });
            }
          }

          await WWBrowserStorage.set(statusKey, statuses);

          if (adItemRaw) {
            let modified = false;

            (['duplicatesInOtherLoc', 'duplicatesInOtherLocNotOld', 'deadLinks'] as const).forEach((prop) => {
              if (prop in adItem) {
                delete adItem[prop];
                modified = true;
              }
            });

            if (modified) {
              localStorage.setItem(adItemKey, JSON.stringify(adItem));
            }
          }

          migratedCount++;
        }));

        console.log(`Migration v9 -> v10 complete: Migrated image statuses for ${migratedCount} ads`);
      },

      // --- MIGRATION from v10 to v11 ---
      10: () => {
        console.log("Running migration v10 -> v11");
        const allItems: Record<string, string> = { ...localStorage };
        const forwardPhones: Record<string, string | null | undefined> = {};
        let removedCount = 0;

        Object.entries(allItems).forEach(([key, value]) => {
          const match = key.match(/^ww2:([^:]+)$/);
          if (!match) {
            return;
          }
          try {
            const adItem: AdItem = JSON.parse(value);
            forwardPhones[match[1].toUpperCase()] = adItem.noPhone ? undefined : adItem.phone;
          } catch (e) {
            console.error(`Migration v10 error processing ad key ${key}:`, e);
          }
        });

        Object.entries(allItems).forEach(([key, value]) => {
          const match = key.match(/^ww2:phone:(.+)$/);
          if (!match) {
            return;
          }

          const phone = match[1];
          try {
            const phoneItem: PhoneItem = JSON.parse(value);
            if (!Array.isArray(phoneItem.ads)) {
              return;
            }

            const retainedAds = phoneItem.ads.filter(adEntry => {
              const id = adEntry.split('|')[0].toUpperCase();
              return forwardPhones[id] === phone;
            });
            const removed = phoneItem.ads.length - retainedAds.length;
            if (removed === 0) {
              return;
            }

            phoneItem.ads = retainedAds;
            localStorage.setItem(key, JSON.stringify(phoneItem));
            removedCount += removed;
          } catch (e) {
            console.error(`Migration v10 error processing phone key ${key}:`, e);
          }
        });

        console.log(`Migration v10 -> v11 complete: Removed ${removedCount} inconsistent phone ad references`);
      }
    };

    console.log(`Upgrading WWStorage from v${parsedVersion} to v${storageMigrations.currentVersion}`);
    for (let i = parsedVersion; i < storageMigrations.currentVersion; i++) {
      if (migrations[i]) {
        try {
          console.log(`Running migration for v${i + 1}...`);
          await migrations[i]();
          console.log(`Migration for v${i + 1} completed.`);
        } catch (e) {
          console.error(`Error during migration for v${i + 1}:`, e);
          return false;
        }
      } else {
        console.warn(`No migration found for version ${i + 1}`);
      }
    }

    localStorage.setItem('ww:storage:version', String(storageMigrations.currentVersion));
    console.log(`WWStorage upgrade complete. Current version: ${storageMigrations.currentVersion}`);
    return true;
  },
};

import {browserApi} from "../globals";

interface PermissionsResponse {
  data_collection: string[] | undefined;
}

interface HostPermissionsResponse {
  google: boolean;
  lens: boolean;
  inspectorEscorte: boolean;
}

const GOOGLE_ORIGIN = 'https://www.google.com/*';
const LENS_ORIGIN = 'https://lens.google.com/*';
const INSPECTOR_ESCORTE_ORIGIN = 'https://api.inspector-escorte.com/*';
const GOTO_RESOLVE_TIMEOUT_MS = 15_000;
const IMAGE_SEARCH_STATUS_KEY = 'ww:img_search_started_for';
// Every iOS browser is WebKit and this extension only runs in Orion on iOS.
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || /iPhone|iPad|iPod/.test(navigator.platform)
  // iPad desktop-mode user agents report Macintosh; real Macs have no touch.
  || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

async function getHostPermissions(): Promise<HostPermissionsResponse> {
  // Orion on iOS declares the host permissions but does not expose a usable
  // permission state through browser.permissions.contains(). The user cannot
  // toggle these permissions either, so treat the manifest grants as active
  // instead of showing false "missing permissions" warnings.
  if (IS_IOS) {
    console.warn('Orion iOS: assuming declared host permissions are granted.');
    return { google: true, lens: true, inspectorEscorte: true };
  }

  const [google, lens, inspectorEscorte] = await Promise.all([
    browserApi.permissions.contains({ origins: [GOOGLE_ORIGIN] }),
    browserApi.permissions.contains({ origins: [LENS_ORIGIN] }),
    browserApi.permissions.contains({ origins: [INSPECTOR_ESCORTE_ORIGIN] }),
  ]);

  return { google, lens, inspectorEscorte };
}

async function resolveUrl(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GOTO_RESOLVE_TIMEOUT_MS);

  try {
    const res = await fetch(url, { redirect: 'follow', signal: controller.signal, credentials: 'include' });
    return res.url;
  } catch (error) {
    console.error(`Error resolving URL "${url}":`, error);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface ImageSearchStepResponse {
  ok: boolean;
  error?: string;
  newCount?: number;
  imgs?: string[];
  manual?: boolean;
  resultCount?: number;
}

function isImageSearchError(item: unknown): boolean {
  return typeof item === 'object'
    && item !== null
    && !Array.isArray(item)
    && (item as {type?: string}).type === 'err';
}

function deduplicateImageResults<T>(results: T[]): T[] {
  const seen = new Set<string>();

  return results.filter(item => {
    if (isImageSearchError(item)) {
      return true;
    }

    const key = JSON.stringify(item);
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

// Lens tabs finish in parallel and each has to merge its results and decrement
// the shared counter. Doing that with read-modify-write calls from every tab
// loses updates (two tabs read the same count and write the same value), which
// leaves the counter above zero and prevents the Publi24 link analysis from
// ever starting. The service worker is single-threaded, so queue the whole
// read-merge-write here to make it atomic.
let imageSearchStepQueue: Promise<unknown> = Promise.resolve();

function stepImageSearch(wwid: string, results: unknown[]): Promise<ImageSearchStepResponse> {
  const performStep = async (): Promise<ImageSearchStepResponse> => {
    const resultsKey = `ww:image_results:${wwid}`;
    const stored = await browserApi.storage.local.get([IMAGE_SEARCH_STATUS_KEY, resultsKey]);
    const status = stored[IMAGE_SEARCH_STATUS_KEY] as { wwid?: string, count?: number, imgs?: string[], manual?: boolean } | undefined;

    if (!status || !status.wwid || typeof status.count !== 'number') {
      return { ok: false, error: 'missing-status' };
    }

    const currentResults = Array.isArray(stored[resultsKey]) ? stored[resultsKey] as unknown[] : [];
    const mergedResults = deduplicateImageResults([...currentResults, ...results]);
    const newCount = status.count - 1;
    const imgs = status.imgs ?? [];
    const manual = status.manual ?? false;

    await browserApi.storage.local.set({ [resultsKey]: mergedResults });
    await browserApi.storage.local.set({
      [IMAGE_SEARCH_STATUS_KEY]: {
        wwid: status.wwid,
        imgs,
        count: newCount,
        manual,
      },
    });

    return { ok: true, newCount, imgs, manual, resultCount: mergedResults.length };
  };

  const queuedStep = imageSearchStepQueue.then(performStep, performStep);
  imageSearchStepQueue = queuedStep.then(() => undefined, () => undefined);

  return queuedStep;
}

browserApi.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'GET_PERMISSIONS') {
    browserApi.permissions.getAll().then((permissions: any) => {
      const response: PermissionsResponse = {
        data_collection: permissions.data_collection,
      };

      sendResponse(response);
    }).catch((error: any) => {
      console.error('Error getting permissions:', error);
      sendResponse({
        data_collection: undefined,
      });
    });

    return true;
  }

  if (message.type === 'GET_HOST_PERMISSIONS') {
    getHostPermissions()
      .then((response) => sendResponse(response))
      .catch((error) => {
        console.error('Error getting host permissions:', error);
        sendResponse({
          google: true,
          lens: true,
          inspectorEscorte: true,
        });
      });

    return true;
  }

  if (message.type === 'BACKGROUND_FETCH') {
    fetch(message.url as string)
      .then(async (res) => {
        if (!res.ok) {
          sendResponse({ ok: false });
          return;
        }
        const data = await res.json();
        sendResponse({ ok: true, data });
      })
      .catch((error) => {
        console.error('BACKGROUND_FETCH error:', error);
        sendResponse({ ok: false });
      });

    return true;
  }

  if (message.type === 'RESOLVE_GOTO_URL') {
    let url: string;

    try {
      url = new URL(message.gotoPath as string, 'https://www.google.com').href;
    } catch (error) {
      console.error(`Error parsing goto path "${message.gotoPath}":`, error);
      sendResponse({ url: null });
      return true;
    }

    resolveUrl(url).then(resolvedUrl => sendResponse({ url: resolvedUrl }));

    return true;
  }

  if (message.type === 'IMAGE_SEARCH_STEP') {
    stepImageSearch(message.wwid as string, message.results as unknown[])
      .then((response) => sendResponse(response))
      .catch((error) => {
        console.error('IMAGE_SEARCH_STEP error:', error);
        sendResponse({ ok: false, error: 'internal-error' });
      });

    return true;
  }

  return false;
});

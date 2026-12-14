import fs from "node:fs";
import {test} from "../../helpers/fixture";
import {COOKIES_JSON, STORAGE_JSON} from "../../helpers/utils";
import {utilsPubli} from "../../helpers/utilsPubli";
import {cdpRoute} from "../../helpers/cdpRoute";

const LISTING_URL = 'https://www.publi24.ro/anunturi/matrimoniale/escorte/cluj/cluj-napoca/';
const BLANK_PHONE_IMAGE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function decompressAdLink(compressed: string): string {
  if (compressed.startsWith('http')) {
    return compressed;
  }

  const parts = compressed.split('/');
  if (parts.length < 2) {
    return compressed;
  }

  const slug = parts[parts.length - 1];
  const path = parts.slice(0, -1).join('/');
  return `https://www.publi24.ro/anunturi/${path}/anunt/titlu-sters/${slug}.html`;
}

test.skip('Favorites global loader preview.', async ({page, context}, testInfo) => {
  testInfo.setTimeout(120000);

  const localStorageData = JSON.parse(fs.readFileSync(STORAGE_JSON, 'utf-8'));
  if (fs.existsSync(COOKIES_JSON)) {
    await context.addCookies(JSON.parse(fs.readFileSync(COOKIES_JSON).toString()));
  }

  const favoritePhones = Object.keys(localStorageData)
    .filter((key) => {
      if (!key.startsWith('ww2:phone:')) {
        return false;
      }

      try {
        const data = JSON.parse(localStorageData[key]);
        return (data.ads || []).length > 0;
      } catch (error) {
        console.error('Failed to parse phone storage:', error);
        return false;
      }
    })
    .slice(0, 3)
    .map(key => key.slice('ww2:phone:'.length));

  if (favoritePhones.length < 3) {
    throw new Error('Need at least 3 phones with ads for the favorites loader preview.');
  }

  localStorageData['ww:favs'] = JSON.stringify(favoritePhones);

  const delayedPhoneData = JSON.parse(localStorageData[`ww2:phone:${favoritePhones[2]}`]);
  const delayedCompressed = delayedPhoneData.ads[0].split('|')[1];
  const delayedUrl = decompressAdLink(delayedCompressed);

  await context.addInitScript((data: Record<string, string>) => {
    if (window.localStorage.getItem('_pw_init') === 'true') {
      return;
    }

    for (const [key, value] of Object.entries(data)) {
      window.localStorage.setItem(key, value);
    }

    window.localStorage.setItem('ww:info-shown', 'true');
    window.localStorage.setItem('ww:manual-image-search-enabled', 'false');
    window.localStorage.setItem('_pw_disable_inspector_escorte_integration', 'true');
    window.localStorage.setItem('_pw_allow_runtime_throttle_errors', 'true');
    window.localStorage.setItem('_pw_init', 'true');
  }, localStorageData);

  await cdpRoute.respondWithStatus(page, 'https://www.publi24.ro/DetailAd/PhoneNumberImages?Length=8', 200, {
    body: BLANK_PHONE_IMAGE,
    contentType: 'text/plain',
  });

  await page.goto(LISTING_URL);
  utilsPubli.clearPopups(page);
  await page.locator('[data-wwid="favs-button"]').waitFor({state: 'visible', timeout: 15000});

  await cdpRoute.respondWithStatus(page, delayedUrl, 200, {
    delay: 10 * 60 * 1000,
    body: '<html><body>slow</body></html>',
    contentType: 'text/html',
  });

  await page.locator('[data-wwid="favs-button"]').click();
  await page.locator('[data-wwid="progress-loader"]').waitFor({state: 'visible', timeout: 15000});
  await page.waitForTimeout(5000);
  await page.pause();
});

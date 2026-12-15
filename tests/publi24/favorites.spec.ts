import {expect, test} from "../helpers/fixture";
import {utilsPubli} from "../helpers/utilsPubli";
import {BrowserContext, ElementHandle, Page} from "playwright-core";
import {cdpRoute} from "../helpers/cdpRoute";

const UPDATED_PHONE = '0726627723';
const BLANK_PHONE_IMAGE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const PHONE_IMAGE_RESPONSE = 'iVBORw0KGgoAAAANSUhEUgAAANwAAABkCAYAAADtw16ZAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAALGSURBVHhe7dfbkeowDABQyqMgyqEXWqGTXNgFLL+CzQ0zC3POJyiJ7Ei2swMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC+wH45npfM6bBbbn/+Opxu/6w4HfJr9seluG0dE+zLJM7HZb8r8rgZjh3JYWZsb5+Hw1I+oXoXfLL6Bd9lL3q20Nbiq+aoG/7hf2JHc3hnw83MQ6sxb87HfYrjc6Wd4rwc978vP9XIaTlkxV5Lsen6vCnCPULxxWZu5RB3sNdi53JoaY+tbYt5qO/RuZ5PFV5oXJXDSrtalKFwshU4XJ+vzGE3fTyvk0PTROxUDg29sbVsMg/ht7DzpcVEw32B9JJ7BdEvtlD81bGvZ73QzsdDWNFbz56J7WnlUJoZ21bz0BLihu/N39XdyQYKonMsWhOPfo8GCTk0xefPxHY0cyjNjG2reSjEGM32LV5uuBdW9VCYl4vSd07RRPc8UviLsS29HDJv3t2GcijCLkabmb/s1YYL1w0d5Yrqya6JTRSLtvWMmdjSWg7RzNhmYq9GcwjSTvdkMeEDhIKZabhUBAMf8vVSncfHJsr+a+QwExs9yyGYGdum89D17LTB5+iu0Okl16vwxDEqNshVs2B6BdX6fSb2ZiiHuzcdJ6dyKK2MjU8Tiia+zFAg1bdDt0lLoVCuusUScrhckXaKdH16zkzs1WgON8Nju9h6Hrr3642Nj9T6Rkinn8ZRKRyN1j7ksxPUkx0g5ZCKqpXX1UzsTA4/Bsf2Y/N5iI2Z5j1d7xvuSxQrcNAspEcFrBRAWK27spU+7ly5elUfjJ3O4WJkbHfvmIesO3N2t69SF3Fv1e7tJlHchboaR6uy3oZ3josy9pUcRsZ29755qBfAtXkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/rDd7h+SFljmIP9RbgAAAABJRU5ErkJggg==';

async function openFavoritePhoneChangeModal(
  page: Page,
  context: BrowserContext,
  {withOtherAd = false}: {withOtherAd?: boolean} = {},
) {
  await utilsPubli.open(context, page);

  const firstAd = await utilsPubli.findFirstAdWithPhone(page);
  await firstAd.waitForSelector('[data-wwid="phone-number"]');
  const phone = await (await firstAd.$('[data-wwid="phone-number"]'))!.innerText();
  const adId = (await firstAd.getAttribute('data-articleid'))!;
  const adUrl = await (await firstAd.$('.article-title a'))!.evaluate((el: HTMLAnchorElement) => el.href);
  await (await firstAd.$('[data-wwid="fav-toggle"]'))!.click();

  const phoneAds = [`${adId}|${adUrl}`];
  if (withOtherAd) {
    await page.evaluate(({phone}) => {
      localStorage.setItem('ww2:OTHER_AD', JSON.stringify({phone, lastSeen: Date.now()}));
    }, {phone});
    phoneAds.push('OTHER_AD|anunturi/matrimoniale/escorte/cluj/cluj-napoca/other-ad/');
    await utilsPubli.setPhoneStorageProp(page, phone, 'adsOptimized', String(Date.now()));
  }

  await utilsPubli.setPhoneStorageProp(page, phone, 'ads', phoneAds);
  await utilsPubli.blockAllAdLoadsExceptPhone(page, phone);
  await utilsPubli.throttleReload(page);

  await page.locator('[data-wwid="favs-button"]').click();

  const modal = page.locator('[data-wwid="favorites-modal"]');
  await expect(modal).toBeVisible();
  await expect(modal.locator('[data-wwid="phone-number"]')).toHaveText(phone);

  await page.route('https://www.publi24.ro/DetailAd/PhoneNumberImages?Length=8', (route) => {
    return route.fulfill({
      status: 200,
      body: PHONE_IMAGE_RESPONSE,
    });
  });

  return {modal, phone};
}

test('Should add favorites and view them.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 0');

  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();
  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 2');
  await page.locator('[data-wwid="favs-button"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();
  await expect(page.locator('[data-wwid="toggle-active"]')).toBeVisible();
  await expect(page.locator('[data-wwid="toggle-inactive"]')).toBeVisible();

  const favs = await page.$$('[data-wwid="favorites-modal"] [data-articleid]');
  expect(favs.length).toEqual(2);
  const panels = await page.$$('[data-wwid="favorites-modal"] [data-wwid="control-panel"]');
  expect(panels.length).toEqual(2);
})

test('Should group favorites based on location.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();

  await utilsPubli.open(context, page, {location: 'brasov/brasov'});

  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 2');
  await page.locator('[data-wwid="favs-button"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();
  await expect(page.locator('[data-wwid="toggle-active"]')).toHaveText('Active (2)');

  expect((await page.$$('[data-wwid="favorites-modal"] [data-wwid="in-location"] [data-wwid="control-panel"]'))
    .length).toEqual(1);
  expect((await page.$$('[data-wwid="favorites-modal"] [data-wwid="not-in-location"] [data-wwid="control-panel"]'))
    .length).toEqual(1);

  const firstHeader = (await page.$$('[data-wwid="favorites-modal"] [data-wwid="favs-header"]'))[0];
  expect(await firstHeader.innerText()).toEqual('În locație (1)');
  const secondHeader = (await page.$$('[data-wwid="favorites-modal"] [data-wwid="favs-header"]'))[1];
  expect(await secondHeader.innerText()).toEqual('În alte locații (1)');
})

test('Should group favorites based on location differently in Bucuresti.', async ({ page, context }, testInfo) => {
  testInfo.setTimeout(90000);

  await utilsPubli.open(context, page, {location: 'bucuresti/sector-3'});

  const sourceAd = await utilsPubli.findFirstAdWithPhone(page);
  const sourceAdId = await sourceAd.getAttribute('data-articleid');
  const sourceAdUrl = await (await sourceAd.$('.article-title a'))?.getAttribute('href');
  const phone = await (await sourceAd.$('[data-wwid="phone-number"]'))?.innerText() ?? '';
  const sourceLocation = await (await sourceAd.$('.article-location'))?.innerText() ?? '';

  expect(sourceAdId).toBeTruthy();
  expect(sourceAdUrl).toBeTruthy();
  expect(phone).toMatch(/^\d+$/);

  const expectedLocation = sourceLocation
    .split(',')
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .sort()
    .join(', ');

  expect(expectedLocation).toMatch(/^Bucuresti, Sector \d+$/);

  const sourceSector = Number(expectedLocation.match(/Sector (\d+)/)![1]);
  const otherSector = sourceSector === 1 ? 2 : 1;

  const favToggle = await sourceAd.$('[data-wwid="fav-toggle"][data-wwstate="off"]');
  expect(favToggle).toBeTruthy();
  await favToggle!.click();

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 1');

  // Make sure the favorite resolves to the exact ad we inspected, not to a newer duplicate.
  const favoriteAds = [`${sourceAdId}|${sourceAdUrl}`];

  const setFavoriteAds = async () => {
    await page.evaluate(({phone, ads}) => {
      const key = `ww2:phone:${phone}`;
      const data = JSON.parse(window.localStorage.getItem(key) || '{}');
      data.ads = ads;
      window.localStorage.setItem(key, JSON.stringify(data));
    }, {phone, ads: favoriteAds});
  };

  await setFavoriteAds();

  const cases = [
    {name: 'Bucuresti county', location: 'bucuresti/', highlighted: false},
    {name: 'same sector', location: `bucuresti/sector-${sourceSector}`, highlighted: false},
    {name: 'different sector', location: `bucuresti/sector-${otherSector}`, highlighted: true},
  ];

  for (const testCase of cases) {
    await test.step(testCase.name, async () => {
      await utilsPubli.open(context, page, {location: testCase.location});

      await setFavoriteAds();

      await page.locator('[data-wwid="favs-button"]').click();
      await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();

      const favoriteAd = page.locator('[data-wwid="favorites-modal"] [data-articleid]');
      await expect(favoriteAd).toHaveCount(1);

      await expect(page.locator('[data-wwid="favorites-modal"] [data-wwid="in-location"] [data-articleid]')).toHaveCount(1);
      await expect(page.locator('[data-wwid="favorites-modal"] [data-wwid="not-in-location"]')).toHaveCount(0);

      const locationText = favoriteAd.locator('.article-location span');
      const locationIcon = favoriteAd.locator('.article-location svg');

      await expect(locationText).toHaveText(expectedLocation);
      await expect(locationText).not.toContainText(`Sector${sourceSector}`);

      if (testCase.highlighted) {
        await expect(locationText).toHaveClass(/highlightSectorText/);
        await expect(locationText).not.toHaveClass(/highlightText/);
        await expect(locationIcon).toHaveClass(/highlightSectorIcon/);
      } else {
        await expect(locationText).not.toHaveClass(/highlight(?:Sector)?Text/);
        await expect(locationIcon).not.toHaveClass(/highlight(?:Sector)?Icon/);
      }

      await page.locator('[data-wwid="favorites-modal"] [data-wwid="close"]').click();
      await expect(page.locator('[data-wwid="favorites-modal"]')).not.toBeVisible();
    });
  }
})

test('Should show favorites with no loading ads.', async ({ page, context }) => {
  await utilsPubli.open(context, page);
  await page.evaluate(() => {
    window.localStorage.setItem('ww:favs', JSON.stringify(['076666655', '076666654']));
    const data = JSON.stringify({
      ads: ["157D910A-5D41-4801-ADB2-EAF84839F6AE|https://www.publi24.ro/anunturi/matrimoniale/escorte/anunt/la-mine-nu-ai-fost-fac-si-deplasari-la-hotel-sau-pensiune/480g243d8g747134dge5hdi17163i9dh.html"],
      height: 155,
    });
    window.localStorage.setItem('ww2:phone:076666655', data);
    window.localStorage.setItem('ww2:phone:076666654', data);
  });
  await utilsPubli.throttleReload(page);

  await page.locator('[data-wwid="favs-button"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();
  await expect(page.locator('[data-wwid="toggle-inactive"]')).toHaveText('Inactive (2)');

  await page.locator('[data-wwid="toggle-inactive"]').click();

  const firstHeader = (await page.$$('[data-wwid="favorites-modal"] [data-wwid="favs-header"]'))[0];
  expect(await firstHeader.innerText()).toEqual('Fără anunțuri active (2)');

  expect(await (await page.$$('[data-wwid="favorites-modal"] [data-wwid="phone-number"]'))[0].innerText())
    .toEqual('076666655')
  expect(await (await page.$$('[data-wwid="favorites-modal"] [data-wwid="phone-number"]'))[1].innerText())
    .toEqual('076666654')

  expect(await page.$$('[data-wwid="favorites-modal"] [data-wwid="whatsapp"]'))
    .toHaveLength(2);
  expect(await page.$$('[data-wwid="favorites-modal"] [data-wwid="height"]'))
    .toHaveLength(2);

  await utilsPubli.throttleReload(page);
  await page.waitForTimeout(200);
  expect(await page.locator('[data-wwid="favs-button"]').innerText()).toEqual('Favorite 0+2');
})

test('Should be able to remove favorite without available ads.', async ({ page, context }) => {
  await utilsPubli.open(context, page);
  await page.evaluate(() => {
    window.localStorage.setItem('ww:favs', JSON.stringify(['076666654']));
    const data = JSON.stringify({
      ads: ["157D910A-5D41-4801-ADB2-EAF84839F6AE|https://www.publi24.ro/anunturi/matrimoniale/escorte/anunt/la-mine-nu-ai-fost-fac-si-deplasari-la-hotel-sau-pensiune/480g243d8g747134dge5hdi17163i9dh.html"],
    });
    window.localStorage.setItem('ww2:phone:076666654', data);
  });
  await utilsPubli.throttleReload(page);

  await page.locator('[data-wwid="favs-button"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();
  await page.locator('[data-wwid="toggle-inactive"]').click();

  await page.locator('[data-wwrmfav="076666654"]').click();
  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 0');
})

test('Should add favorites and remove one.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 0');

  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();
  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();

  await page.locator('[data-wwid="favs-button"]').click();
  await page.locator('[data-wwid="favorites-modal"] [data-wwid="fav-toggle"]').first().click();

  const favs = await page.$$('[data-wwid="favorites-modal"] [data-articleid]');
  expect(favs.length).toEqual(1);

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 1');
})

test('Should add favorites and remove all with confirmation.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 0');

  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();
  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();
  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();

  await page.locator('[data-wwid="favs-button"]').click();

  const clearButton = page.locator('[data-wwid="clear-favorites"]');
  await expect(clearButton).toHaveText('șterge tot');
  await expect(clearButton).toHaveAttribute('data-wwconfirm', 'false');

  await clearButton.click();
  await expect(clearButton).toHaveText('sigur?');
  await expect(clearButton).toHaveAttribute('data-wwconfirm', 'true');
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();
  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 3');

  await clearButton.click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).not.toBeVisible();
  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 0');
})

test('Should optimize phone ads and display newest for favorite.', async ({ page, context }, testInfo) => {
  testInfo.setTimeout(55000);

  const awaitOptimization = async (timeout = 15000) =>
    await page.waitForEvent('console', {
        predicate:  msg =>
          msg.text().includes(`Optimized first ad for favorite ${phone}`),
        timeout,
      }
    );

  await utilsPubli.open(context, page);

  const ad: ElementHandle = await utilsPubli.findAdWithDuplicates(page);
  const phone = await (await ad.$('[data-wwid="phone-number"]')).innerText();

  await (await ad.$('[data-wwid="fav-toggle"]')).click();
  await utilsPubli.blockAllAdLoadsExceptPhone(page, phone);
  await utilsPubli.throttleReload(page);
  await awaitOptimization();
  await page.locator('[data-wwid="favs-button"]').click();
  const adId = await (await page.waitForSelector('[data-wwid="favorites-modal"] [data-articleid]')).getAttribute('data-articleid');

  await page.evaluate((phone) => {
    const data = JSON.parse(window.localStorage.getItem(`ww2:phone:${phone}`));
    data.ads = data.ads.reverse();
    data.adsOptimized = 0;
    window.localStorage.setItem(`ww2:phone:${phone}`, JSON.stringify(data));
  }, phone);

  await page.locator('[data-wwid="close"]').click();
  await page.waitForTimeout(100);
  await utilsPubli.throttleReload(page);
  const adCount = +await (await page.waitForSelector(`[data-articleid="${adId}"] [data-wwid="duplicates-count"]`)).innerText();
  await awaitOptimization(adCount * 5000);
  await page.locator('[data-wwid="favs-button"]').click();
  expect(await (await page.$('[data-wwid="favorites-modal"] [data-articleid]')).getAttribute('data-articleid'))
    .toEqual(adId);
})

test('Should display all favorite information.', async ({ page, context }) => {
  await utilsPubli.open(context, page);
  const ad: ElementHandle = await utilsPubli.findAdWithDuplicates(page);
  const phone = await (await ad.$('[data-wwid="phone-number"]')).innerText();
  await (await ad.$('[data-wwid="fav-toggle"]')).click();

  await page.locator('[data-wwid="favs-button"]').click();

  const modal = page.locator('[data-wwid="favorites-modal"]');
  await expect(modal).toBeVisible();

  await expect(modal.locator('[data-wwid="phone-number"]')).toHaveText(phone);
  await expect(modal.locator('[data-wwid="duplicates-container"]')).toBeVisible();
  await expect(modal.locator('[data-wwid="fav-toggle"][data-wwstate="on"]')).toBeVisible();
})

test('Should transfer favorite when the old phone has no other ads and the ad phone number changes.', async ({ page, context }) => {
  const {modal} = await openFavoritePhoneChangeModal(page, context);

  await modal.locator('[data-wwid="investigate"]').click();
  await expect(modal.locator('[data-wwid="phone-number"]')).toHaveText(UPDATED_PHONE);
  await expect(modal.locator('[data-wwid="fav-toggle"][data-wwstate="on"]')).toBeVisible();
})

test('Should not transfer favorite when the old phone still has other ads.', async ({ page, context }) => {
  const {modal, phone} = await openFavoritePhoneChangeModal(page, context, {withOtherAd: true});

  await modal.locator('[data-wwid="investigate"]').click();
  await expect(modal.locator('[data-wwid="phone-number"]')).toHaveText(UPDATED_PHONE);
  await expect(modal.locator('[data-wwid="fav-toggle"][data-wwstate="off"]')).toBeVisible();

  const favorites = await page.evaluate(() => JSON.parse(localStorage.getItem('ww:favs') || '[]'));
  expect(favorites).toContain(phone);
  expect(favorites).not.toContain(UPDATED_PHONE);
})

test('Should show favorite without phone after reanalysis, then move it to inactive.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  const ad = await utilsPubli.findAdWithoutDuplicates(page);
  const phone = await (await ad.$('[data-wwid="phone-number"]'))!.innerText();
  const adId = (await ad.getAttribute('data-articleid'))!;
  await (await ad.$('[data-wwid="fav-toggle"]'))!.click();

  await page.locator('[data-wwid="favs-button"]').click();

  const modal = page.locator('[data-wwid="favorites-modal"]');
  await expect(modal).toBeVisible();

  const favoriteAd = modal.locator(`[data-articleid="${adId}"]`);
  await expect(favoriteAd.locator('[data-wwid="phone-number"]')).toHaveText(phone);

  await page.route('https://www.publi24.ro/DetailAd/PhoneNumberImages?Length=8', (route) => {
    return route.fulfill({status: 200, body: BLANK_PHONE_IMAGE});
  });
  await modal.locator('[data-wwid="investigate"]').click();

  await expect.poll(async () => (await utilsPubli.getAdStorageData(page, adId)).noPhone, {timeout: 20000}).toBe(1);
  await expect(favoriteAd).toBeVisible();
  await expect(favoriteAd.locator('[data-wwid="no-phone-message"]')).toBeVisible();
  await expect(favoriteAd.locator('[data-wwid="phone-number"]')).toHaveCount(0);
  await expect.poll(async () => {
    const phoneAds = await utilsPubli.getPhoneAds(page, phone);
    return phoneAds.some(entry => entry.split('|')[0].toUpperCase() === adId.toUpperCase());
  }, {timeout: 60000}).toBe(false);

  await modal.locator('[data-wwid="close"]').click();
  await expect(modal).not.toBeVisible();

  await page.locator('[data-wwid="favs-button"]').click();
  await expect(modal).toBeVisible();
  await page.locator('[data-wwid="toggle-inactive"]').click();
  await expect(modal.locator('[data-wwid="no-ads"] [data-wwid="phone-number"]')).toHaveText(phone);
})

test('Should show new ad when previous was inactive but new appeared.', async ({ page, context }) => {
  await utilsPubli.open(context, page);
  const url = page.url();

  const firstAd =  await utilsPubli.findFirstAdWithPhone(page);
  const phone = await (await firstAd.$('[data-wwid="phone-number"]')).innerText();
  await (await firstAd.$('[data-wwid="fav-toggle"]')).click();

  await page.evaluate((innerPhone) => {
    window.localStorage.setItem(`ww2:phone:${innerPhone}`, JSON.stringify({}));
  }, phone);
  await utilsPubli.goto(page, url + '?pag=10');
  await page.locator('[data-wwid="favs-button"]').click();
  await page.waitForTimeout(100);
  await page.locator('[data-wwid="toggle-inactive"]').click();
  expect(await (await page.$$('[data-wwid="favorites-modal"] [data-wwid="no-ads"] [data-wwid="phone-number"]'))[0].innerText())
    .toEqual(phone)

  await page.locator('[data-wwid="close"]').click();
  await page.waitForTimeout(100);
  await utilsPubli.goto(page, url);
  await page.waitForTimeout(1000);
  await page.locator('[data-wwid="favs-button"]').click();
  await page.waitForTimeout(500);
  expect(await (await page.$('[data-wwid="favorites-modal"] [data-wwid="in-location"] [data-wwid="phone-number"]')).innerText())
    .toEqual(phone)
})

test('Should show appropriate empty messages for active and inactive tabs.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await page.locator('[data-wwid="favs-button"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();

  await expect(page.locator('[data-wwid="toggle-active"]')).not.toBeVisible();
  await expect(page.locator('[data-wwid="toggle-inactive"]')).not.toBeVisible();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toContainText('Nu ai încă anunțuri favorite. Apasă pe butonul cu steluța pe anunț ca să le adaugi aici.');

  await page.locator('[data-wwid="close"]').click();
  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();
  await page.locator('[data-wwid="favs-button"]').click();
  await page.locator('[data-wwid="toggle-inactive"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toContainText('Nu sunt favorite fără anunțuri active.');

  await page.locator('[data-wwid="close"]').click();
  await page.locator('[data-wwid="fav-toggle"][data-wwstate="on"]').first().click();
  await page.evaluate(() => {
    window.localStorage.setItem('ww:favs', JSON.stringify(['076666655']));
    const data = JSON.stringify({
      ads: ["157D910A-5D41-4801-ADB2-EAF84839F6AE|https://www.publi24.ro/anunturi/matrimoniale/escorte/anunt/la-mine-nu-ai-fost-fac-si-deplasari-la-hotel-sau-pensiune/480g243d8g747134dge5hdi17163i9dh.html"],
      height: 155,
    });
    window.localStorage.setItem('ww2:phone:076666655', data);
  });
  await utilsPubli.throttleReload(page);

  await page.locator('[data-wwid="favs-button"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toContainText('Nu ai anunțuri active favorite. Apasă pe butonul cu steluța pe anunț ca să le adaugi aici.');
})

test('Should re-open on reload', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  await page.locator('[data-wwid="fav-toggle"][data-wwstate="off"]').first().click();
  await page.locator('[data-wwid="favs-button"]').click();
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();

  await utilsPubli.throttleReload(page);
  await page.waitForTimeout(200);
  await expect(page.locator('[data-wwid="favorites-modal"]')).toBeVisible();
})

test('Should show load error in favorites modal for non-404 failures.', async ({ page, context }) => {
  await utilsPubli.open(context, page);

  const candidates = await page.$$eval('[data-articleid]', elements =>
    elements
      .filter(element => !element.querySelector('[data-wwid="duplicates-container"]'))
      .map(element => ({
        id: element.getAttribute('data-articleid') || '',
        phone: element.querySelector('[data-wwid="phone-number"]')?.textContent?.trim() || '',
      }))
      .filter(ad => ad.id && ad.phone)
  );
  const uniqueAds = candidates.filter((ad, index, ads) =>
    ads.findIndex(other => other.phone === ad.phone) === index
  );
  const [firstAd, secondAd] = uniqueAds;

  if (!firstAd || !secondAd) {
    throw new Error('Could not find two ads with unique phones in favorites test.');
  }

  const ad = page.locator(`[data-articleid="${firstAd.id}"]`);
  const second = page.locator(`[data-articleid="${secondAd.id}"]`);
  const adId = firstAd.id;
  const adUrl = await ad.locator('.article-title a').evaluate((el: HTMLAnchorElement) => el.href);

  await ad.locator('[data-wwid="fav-toggle"]').click();
  await second.locator('[data-wwid="fav-toggle"]').click();

  await utilsPubli.throttleReload(page);

  const phoneAdUrl = adUrl.replace(/\/anunt\/[^/]+\/([^/]+)\.html$/, '/anunt/titlu-sters/$1.html');
  await cdpRoute.respondWithStatus(page, phoneAdUrl, 500, {
    body: 'Internal Server Error',
    contentType: 'text/plain',
  });

  await page.locator('[data-wwid="favs-button"]').click();

  const modal = page.locator('[data-wwid="favorites-modal"]');
  await expect(modal).toBeVisible();
  await expect(modal.locator('[data-articleid]')).toHaveCount(1);

  const summary = modal.locator('[data-wwid="load-errors-toggle"]');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('1 anunț a eșuat la încărcare. Vezi eroare.');

  const errorDisplay = modal.locator('[data-wwid="load-error"]');
  await expect(errorDisplay).toBeHidden();
  await summary.click();
  await expect(errorDisplay).toBeVisible();
  await expect(errorDisplay).toContainText(`Eroare la încărcarea anunțului ${adId}`);

  await expect(modal.locator('[data-wwid="no-ads"]')).toHaveCount(0);
  await expect(modal.locator('[data-wwid="toggle-active"]')).toContainText('(1)');
  await expect(modal.locator('[data-wwid="toggle-inactive"]')).toContainText('(0)');
});

test('Should show clear favorites action after 6 seconds while loading and cancel requests.', async ({ page, context }, testInfo) => {
  await utilsPubli.open(context, page);

  const ad = await utilsPubli.findFirstAdWithPhone(page);
  const adUrl = await (await ad.$('.article-title a'))!.evaluate((el: HTMLAnchorElement) => el.href);
  await (await ad.$('[data-wwid="fav-toggle"]'))!.click();
  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 1');

  const phoneAdUrl = adUrl.replace(/\/anunt\/[^/]+\/([^/]+)\.html$/, '/anunt/titlu-sters/$1.html');
  await cdpRoute.respondWithStatus(page, phoneAdUrl, 200, {
    delay: 10 * 60 * 1000,
    body: '<html></html>',
    contentType: 'text/html',
  });
  await utilsPubli.throttleReload(page);

  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 1');
  await page.locator('[data-wwid="favs-button"]').click({force: true});
  const loader = page.locator('[data-wwid="loader"][role="status"]');
  await expect(loader).toBeVisible();

  const clearButton = page.locator('[data-wwid="clear-favorites-loading"]');
  await page.waitForTimeout(5000);
  await expect(clearButton).toHaveCount(0);
  await expect(clearButton).toBeVisible({timeout: 3000});
  await expect(clearButton).toHaveText('Șterge favoritele');

  await clearButton.click();
  await expect(loader).toHaveCount(0);
  await expect(page.locator('[data-wwid="favs-button"]')).toHaveText('Favorite 0');
  expect(await page.evaluate(() => window.localStorage.getItem('ww:favs'))).toBeNull();
});

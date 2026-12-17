import {expect, test} from '@playwright/test';
import type {AutoHideCriterias} from '../../src/publi24/core/storage';

let AUTO_HIDE_CRITERIA: typeof import('../../src/publi24/core/hideReasons').AUTO_HIDE_CRITERIA;
let textParser: typeof import('../../src/publi24/core/textParser').textParser;
let utils: typeof import('../../src/common/utils').utils;

test.beforeAll(async () => {
  (globalThis as any).chrome = {};
  Object.defineProperty(globalThis, 'navigator', {
    value: {platform: '', userAgent: ''},
    configurable: true,
  });
  ({AUTO_HIDE_CRITERIA} = await import('../../src/publi24/core/hideReasons'));
  ({textParser} = await import('../../src/publi24/core/textParser'));
  ({utils} = await import('../../src/common/utils'));
});

const getMatchedReasons = (title: string, description: string, criterias: AutoHideCriterias): string[] => {
  const normalizedTitle = utils.removeDiacritics(title);
  const normalizedContent = utils.removeDiacritics(title + ' ' + description);
  const contentData = textParser.extractAdContentDataFromText(normalizedTitle, normalizedContent);

  return Object.entries(AUTO_HIDE_CRITERIA)
    .filter(([criteria]) => !!criterias[criteria as keyof AutoHideCriterias])
    .flatMap(([criteria, props]) => {
      const dataItem = contentData.find(([key]) => key === props.value);
      return dataItem && props.condition(criterias, dataItem[1]) ? [props.reason(criterias)] : [];
    });
};

test('Should automatically hide based on max age.', () => {
  const reasons = getMatchedReasons('Am 27 de ani', 'Buna', {maxAge: true, maxAgeValue: 26});
  expect(reasons).toEqual(['peste 26 de ani']);
});

test('Should automatically hide based on min height.', () => {
  const reasons = getMatchedReasons('Buna', 'Am 1.64', {minHeight: true, minHeightValue: 165});
  expect(reasons).toEqual(['sub 165cm']);
});

test('Should automatically hide based on max height.', () => {
  const reasons = getMatchedReasons('Buna', 'Inaltime 171cm', {maxHeight: true, maxHeightValue: 170});
  expect(reasons).toEqual(['peste 170cm']);
});

test('Should automatically hide based on max weight.', () => {
  const reasons = getMatchedReasons('Buna', '56KG', {maxWeight: true, maxWeightValue: 55});
  expect(reasons).toEqual(['peste 55kg']);
});

test('Should automatically hide if trans mentioned.', () => {
  const reasons = getMatchedReasons('Buna sunt transsexuala', '', {trans: true});
  expect(reasons).toEqual(['transsexual']);
});

test('Should automatically hide if botoxed.', () => {
  const reasons = getMatchedReasons('Buna', 'Siliconata', {botox: true});
  expect(reasons).toEqual(['siliconată']);
});

test('Should automatically hide if only trips.', () => {
  const reasons = getMatchedReasons('Buna', 'Numai deplasari', {onlyTrips: true});
  expect(reasons).toEqual(['numai deplasări']);
});

test('Should only match onlyTrips for only trips ad.', () => {
  const criterias: AutoHideCriterias = {
    maxAge: true,
    minHeight: true,
    maxHeight: true,
    maxWeight: true,
    mature: true,
    trans: true,
    botox: true,
    onlyTrips: true,
    showWeb: true,
    btsRisc: true,
    party: true,
  };
  const reasons = getMatchedReasons('Buna', 'Numai deplasari', criterias);
  expect(reasons).toEqual(['numai deplasări']);
});

test('Should automatically hide if show web.', () => {
  const reasons = getMatchedReasons('Buna', 'Ofer show web', {showWeb: true});
  expect(reasons).toEqual(['oferă show web']);
});

test('Should automatically hide if bts risk.', () => {
  const reasons = getMatchedReasons('Buna', 'cum vrei tu', {btsRisc: true});
  expect(reasons).toEqual(['risc bts']);
});

test('Should automatically hide if party.', () => {
  const reasons = getMatchedReasons('Buna', 'Fac party si deplasari', {party: true});
  expect(reasons).toEqual(['face party']);
});

test('Should automatically hide if mature.', () => {
  const reasons = getMatchedReasons('Buna matură 40 ani', '', {mature: true});
  expect(reasons).toEqual(['matură']);
});

import React, { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react';
import AdsModal from '../../Common/Partials/AdsModal/AdsModal';
import { WWStorage, AdUuid } from '../../../core/storage';
import {AdData, adData} from '../../../core/adData';
import {PhoneIcon} from "../../Common/Icons/PhoneIcon";
import {misc} from "../../../core/misc";
import {inspectorEscorteApi, InspectorAd} from '../../../core/inspectorEscorteApi';
import AdsList from '../../Common/Partials/AdList/AdsList';
import {renderer} from '../../../core/renderer';
import {IS_MOBILE_VIEW} from '../../../../common/globals';
import type {LoadErrorGroup} from '../../Common/LoadErrors/LoadErrors';

const PAGE_SIZE = 15;
const MODAL_PRIORITY = 200;

type PhoneSearchRootProps = {
  onClose: () => void;
};

const DEBOUNCE_DELAY = 1500;

const PhoneSearchModalRoot: React.FC<PhoneSearchRootProps> = ({ onClose }) => {
  const [listState, setListState] = useState<{ads: AdData[], breaks: number[], errorGroups: LoadErrorGroup[]} | null>(null);
  const [searchedPhone, setSearchedPhone] = useState<string | null>(null);
  const [source, setSource] = useState<'inspector-escorte' | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const pendingUuidsRef = useRef<AdUuid[]>([]);
  const pendingInspectorAdsRef = useRef<InspectorAd[]>([]);
  const totalCountRef = useRef<number>(0);
  const savedScrollRef = useRef<{el: HTMLElement, top: number} | null>(null);

  const debounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const registerAds = useCallback((context: HTMLElement, showDuplicates: boolean) => {
    renderer.registerAdsInContext(context, {
      updateSeenTime: true,
      analysisPriority: MODAL_PRIORITY,
      renderOptions: {showDuplicates, expectedPhone: searchedPhone || undefined},
    });
  }, [searchedPhone]);

  const loadNextPage = useCallback(async () => {
    const el = document.querySelector('[data-wwid="ads-modal"]') as HTMLElement | null;
    if (el) {
      savedScrollRef.current = {el, top: el.scrollTop};
    }

    setIsLoadingMore(true);
    try {
      let result: {ads: AdData[], errors: string[]};

      if (pendingInspectorAdsRef.current.length > 0) {
        const batch = pendingInspectorAdsRef.current.splice(0, PAGE_SIZE);
        result = await adData.loadInInspectorAdsData(batch, searchedPhone!, undefined, MODAL_PRIORITY);
      } else {
        const batch = pendingUuidsRef.current.splice(0, PAGE_SIZE);
        if (batch.length === 0) {
          return;
        }
        result = await adData.loadInAdsData(batch, undefined, MODAL_PRIORITY);
      }

      setListState((prev) => {
        const prevAds = prev?.ads ?? [];
        return {
          ads: [...prevAds, ...result.ads],
          breaks: [...(prev?.breaks ?? []), prevAds.length],
          errorGroups: [...(prev?.errorGroups ?? []), {position: prevAds.length, errors: result.errors}],
        };
      });
    } finally {
      setIsLoadingMore(false);
    }
  }, [searchedPhone]);

  const performLocalSearch = useCallback(async (phoneToSearch: string) => {
    setIsLoading(true);
    try {
      const uuids = WWStorage.getPhoneAds(phoneToSearch) || [];
      totalCountRef.current = uuids.length;
      pendingUuidsRef.current = uuids.slice(PAGE_SIZE);
      const firstBatch = uuids.slice(0, PAGE_SIZE);

      if (firstBatch.length > 0) {
        const {ads: items, errors} = await adData.loadInAdsData(
          firstBatch,
          (uuid: string) => WWStorage.removePhoneAd(phoneToSearch, uuid),
          MODAL_PRIORITY,
        );
        setListState({ads: items, breaks: [], errorGroups: [{position: 0, errors}]});
      } else {
        setListState({ads: [], breaks: [], errorGroups: []});
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  const performSearch = useCallback(async (phoneToSearch: string) => {
    setSearchedPhone(phoneToSearch);
    setIsLoading(true);

    try {
      const enabled = await inspectorEscorteApi.isEnabledAndAvailable();

      if (enabled) {
        const allInspectorAds = await adData.fetchInspectorEscorteAds(phoneToSearch);
        setSource('inspector-escorte');

        totalCountRef.current = allInspectorAds.length;
        pendingInspectorAdsRef.current = allInspectorAds.slice(PAGE_SIZE);
        const firstBatch = allInspectorAds.slice(0, PAGE_SIZE);
        const {ads: items, errors} = await adData.loadInInspectorAdsData(firstBatch, phoneToSearch, undefined, MODAL_PRIORITY);
        setListState({ads: items, breaks: [], errorGroups: [{position: 0, errors}]});

        return;
      }

      setSource(undefined);
      await performLocalSearch(phoneToSearch);
    } catch (error) {
      console.error('Failed to search phone ads.', error);
      setSource(undefined);
      setListState({ads: [], breaks: [], errorGroups: []});
    } finally {
      setIsLoading(false);
    }
  }, [performLocalSearch]);

  const handleInputChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = event.target.value;
    setListState(null);
    setSearchedPhone(null);
    setSource(undefined);
    pendingUuidsRef.current = [];
    pendingInspectorAdsRef.current = [];
    totalCountRef.current = 0;

    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    if (rawValue.trim()) {
      debounceTimeoutRef.current = setTimeout(() => {
        const cleanedPhone = rawValue.replace(/^\+?40/, '0').replace(/\s+/g, '');

        if (cleanedPhone) {
          performSearch(cleanedPhone);
        } else {
          setListState({ads: [], breaks: [], errorGroups: []});
        }
      }, DEBOUNCE_DELAY);
    }
  }, [performSearch]);

  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (savedScrollRef.current) {
      const {el, top} = savedScrollRef.current;
      el.scrollTop = top;
      savedScrollRef.current = null;
    }
  }, [listState]);

  const renderAds = useCallback((ads: AdData[], sectionBreaks?: number[], errorGroups?: LoadErrorGroup[]) => (
    <AdsList
      adsData={ads}
      sectionBreaks={sectionBreaks}
      errorGroups={errorGroups}
      isMobile={IS_MOBILE_VIEW}
      onRegister={registerAds}
    />
  ), [registerAds]);

  return (
    <AdsModal
      {...({ source, sourcePhone: source === 'inspector-escorte' ? searchedPhone : undefined } as any)}
      close={onClose}
      adsData={listState?.ads ?? null}
      errorGroups={listState?.errorGroups}
      title={<><PhoneIcon fill={misc.getPubliTheme() === 'dark' ? '#bfbfbf' : '#fff'}/> Anunțuri</>}
      onInputChange={handleInputChange}
      totalCount={totalCountRef.current || undefined}
      hasMore={pendingUuidsRef.current.length > 0 || pendingInspectorAdsRef.current.length > 0}
      isLoadingMore={isLoadingMore}
      isLoading={isLoading}
      onLoadMore={loadNextPage}
      sectionBreaks={listState?.breaks}
      renderAds={renderAds}
    />
  );
};

export default PhoneSearchModalRoot;

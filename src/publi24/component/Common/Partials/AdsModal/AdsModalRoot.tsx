import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {adData, AdData} from "../../../../core/adData";
import AdsModal from "./AdsModal";
import {AdUuid, WWStorage} from "../../../../core/storage";
import GlobalLoader from "../../GlobalLoader/GlobalLoader";
import {modalState} from "../../../../../common/modalState";
import {inspectorEscorteApi, InspectorAd} from "../../../../core/inspectorEscorteApi";
import AdsList from "../AdList/AdsList";
import {renderer} from "../../../../core/renderer";
import {IS_MOBILE_VIEW} from "../../../../../common/globals";
import {hostPermissions} from "../../../../core/hostPermissions";
import type {LoadErrorGroup} from "../../LoadErrors/LoadErrors";

const PAGE_SIZE = 10;
const MODAL_PRIORITY = 200;

type AdsModalRootProps = {
  close: () => void;
  phone: string;
  source?: 'inspector-escorte';
  inspectorAds?: InspectorAd[];
};

const AdsModalRoot: React.FC<AdsModalRootProps> = ({
  close,
  phone,
  source,
  inspectorAds,
}) => {
  const [listState, setListState] = useState<{ads: AdData[], breaks: number[], errorGroups: LoadErrorGroup[]} | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [removedNow, setRemovedNow] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const pendingUuidsRef = useRef<AdUuid[]>([]);
  const pendingInspectorAdsRef = useRef<InspectorAd[]>([]);
  const totalCountRef = useRef<number>(0);
  const savedScrollRef = useRef<{el: HTMLElement, top: number} | null>(null);

  const registerAds = useCallback((context: HTMLElement, showDuplicates: boolean) => {
    renderer.registerAdsInContext(context, {
      updateSeenTime: true,
      analysisPriority: MODAL_PRIORITY,
      renderOptions: {showDuplicates, expectedPhone: phone},
    });
  }, [phone]);

  const clean = useCallback((uuid: string) => {
    WWStorage.removePhoneAd(phone, uuid);
    setRemovedNow((n) => n + 1);
  }, [phone]);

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
        result = await adData.loadInInspectorAdsData(batch, phone, clean, MODAL_PRIORITY);
      } else {
        const batch = pendingUuidsRef.current.splice(0, PAGE_SIZE);
        if (batch.length === 0) {
          return;
        }
        result = await adData.loadInAdsData(batch, clean, MODAL_PRIORITY);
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
  }, [phone, clean]);

  useEffect(() => {
    const load = async () => {
      setLoadingProgress(0);
      const localAds = WWStorage.getPhoneAds(phone);

      if (source === 'inspector-escorte') {
        const allInspectorAds = inspectorAds ?? await adData.fetchInspectorEscorteAds(phone);
        const mergedSources = inspectorEscorteApi.mergeDuplicateSources(allInspectorAds, localAds);

        totalCountRef.current = mergedSources.inspectorAds.length + mergedSources.localOnlyAds.length;

        const firstInspectorBatch = mergedSources.inspectorAds.slice(0, PAGE_SIZE);
        const firstLocalBatch = mergedSources.localOnlyAds.slice(0, PAGE_SIZE - firstInspectorBatch.length);
        pendingInspectorAdsRef.current = mergedSources.inspectorAds.slice(firstInspectorBatch.length);
        pendingUuidsRef.current = mergedSources.localOnlyAds.slice(firstLocalBatch.length);

        const totalToLoad = firstInspectorBatch.length + firstLocalBatch.length;
        let inspectorCompleted = 0;
        let localCompleted = 0;
        const updateProgress = () => {
          setLoadingProgress(totalToLoad > 0 ? (inspectorCompleted + localCompleted) / totalToLoad : 1);
        };

        const [inspectorResult, localResult] = await Promise.all([
          adData.loadInInspectorAdsData(firstInspectorBatch, phone, clean, MODAL_PRIORITY, (completed) => {
            inspectorCompleted = completed;
            updateProgress();
          }),
          adData.loadInAdsData(firstLocalBatch, clean, MODAL_PRIORITY, (completed) => {
            localCompleted = completed;
            updateProgress();
          }),
        ]);
        const localSectionBreak = inspectorResult.ads.length > 0 && localResult.ads.length > 0
          ? [inspectorResult.ads.length]
          : [];
        setListState({
          ads: [...inspectorResult.ads, ...localResult.ads],
          breaks: localSectionBreak,
          errorGroups: [{position: 0, errors: [...inspectorResult.errors, ...localResult.errors]}],
        });
      } else {
        pendingInspectorAdsRef.current = [];
        pendingUuidsRef.current = localAds.slice(PAGE_SIZE);

        totalCountRef.current = localAds.length;
        const firstBatch = localAds.slice(0, PAGE_SIZE);
        const {ads: items, errors} = await adData.loadInAdsData(firstBatch, clean, MODAL_PRIORITY, (completed, total) => {
          setLoadingProgress(total > 0 ? completed / total : 1);
        });
        setListState({ads: items, breaks: [], errorGroups: [{position: 0, errors}]});
      }
    };

    load();
  }, []);

  const cleanupUrl = () => {
    modalState.revertOpen();
  };
  useEffect(() => {
    modalState.pushOpen('ads', {phone});
  }, [phone]);

  const hasPendingMore = pendingInspectorAdsRef.current.length > 0 || pendingUuidsRef.current.length > 0;
  const showInspectorPermissionWarning = !hostPermissions.get().inspectorEscorte;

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

  if (listState === null) {
    return <GlobalLoader progress={loadingProgress}/>;
  }

  return (
    <AdsModal
      phone={phone}
      adsData={listState.ads}
      errorGroups={listState.errorGroups}
      removed={removedNow}
      close={close}
      onCleanup={cleanupUrl}
      source={source}
      totalCount={totalCountRef.current}
      hasMore={hasPendingMore}
      isLoadingMore={isLoadingMore}
      onLoadMore={loadNextPage}
      sectionBreaks={listState.breaks}
      renderAds={renderAds}
      pageSize={PAGE_SIZE}
      showInspectorPermissionWarning={showInspectorPermissionWarning}
    />
  );
};

export default AdsModalRoot;

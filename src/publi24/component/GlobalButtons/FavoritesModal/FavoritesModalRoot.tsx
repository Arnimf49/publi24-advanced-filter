import React, { useState, useEffect, useCallback, useRef } from 'react';
import GlobalLoader from '../../Common/GlobalLoader/GlobalLoader';
import FavoritesModal from './FavoritesModal';
import styles from './FavoritesModal.module.scss';
import { WWStorage } from '../../../core/storage';
import {adData, FavoritesData} from "../../../core/adData";
import type {AdData} from "../../../core/adData";
import {modalState} from "../../../../common/modalState";
import {misc} from "../../../core/misc";
import AdsList from "../../Common/Partials/AdList/AdsList";
import PhoneAndTagsRoot from "../../Common/Partials/PhoneAndTags/PhoneAndTagsRoot";
import {renderer} from "../../../core/renderer";
import {IS_MOBILE_VIEW} from "../../../../common/globals";
import {Ad} from "./Ad";
import {page} from "../../../../common/page";

type FavoritesModalRootProps = {
  onClose: () => void;
};

const registerAds = (context: HTMLElement, showDuplicates: boolean) => {
  renderer.registerAdsInContext(context, {updateSeenTime: true, renderOptions: {showDuplicates}});
};

const FavoritesModalRoot: React.FC<FavoritesModalRootProps> = ({ onClose }) => {
  const [favoritesData, setFavoritesData] = useState<FavoritesData | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [showClearAction, setShowClearAction] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const closingRef = useRef(false);

  const fetchData = useCallback(async (loading: boolean = true) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (loading) {
      setFavoritesData(null);
      setLoadingProgress(0);
    }

    try {
      const data = await adData.loadFavoritesData((completed, total) => {
        if (!controller.signal.aborted) {
          setLoadingProgress(total > 0 ? completed / total : 1);
        }
      }, controller.signal);
      if (!controller.signal.aborted) {
        setFavoritesData(data);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error('Failed loading favorites data:', error);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    fetchData();
    const onFavsChange = () => {
      if (!closingRef.current) {
        fetchData(false);
      }
    };
    WWStorage.onFavsChanged(onFavsChange);
    return () => {
      abortControllerRef.current?.abort();
      WWStorage.removeOnFavsChanged(onFavsChange);
    };
  }, [fetchData]);

  useEffect(() => {
    if (favoritesData !== null) {
      setShowClearAction(false);
      return;
    }

    const timeout = setTimeout(() => {
      setShowClearAction(true);
    }, 6000);
    return () => clearTimeout(timeout);
  }, [favoritesData]);

  const cleanUpUrl = () => {
    modalState.revertOpen();
  };
  useEffect(() => {
    modalState.pushOpen('favorites');
  }, []);

  const handleClearFavorites = useCallback(() => {
    closingRef.current = true;
    abortControllerRef.current?.abort();
    WWStorage.clearFavorites();
    onClose();
  }, [onClose]);

  const handleRemoveNoAd = useCallback((phone: string) => {
    WWStorage.toggleFavorite(phone);
    setFavoritesData(prevData => {
      if (!prevData) return null;
      return {
        ...prevData,
        noAds: prevData.noAds.filter(p => p !== phone),
      };
    });
  }, []);

  const renderAds = useCallback((ads: AdData[]) => (
    <AdsList
      adsData={ads}
      showDuplicates={true}
      isMobile={IS_MOBILE_VIEW}
      onRegister={registerAds}
    />
  ), []);

  if (favoritesData === null) {
    return <GlobalLoader
      progress={loadingProgress}
      message={`La ${page.getDefaultThrottleAfter()}+ de favorite durează mai mult să încarce, din cauza limitarilor de la Publi24.`}
      bottomAction={showClearAction ? (
        <button
          type="button"
          className={styles.clearFavoritesActionButton}
          onClick={handleClearFavorites}
          data-wwid="clear-favorites-loading"
        >
          Șterge favoritele
        </button>
      ) : undefined}
    />;
  }

  return (
    <FavoritesModal
      onClose={onClose}
      onClearFavorites={handleClearFavorites}
      onRemoveNoAd={handleRemoveNoAd}
      inLocationAds={favoritesData.inLocation}
      notInLocationAds={favoritesData.notInLocation}
      noAdsItems={favoritesData.noAds}
      errors={favoritesData.errors}
      onCleanup={cleanUpUrl}
      isDark={misc.getPubliTheme() === 'dark'}
      topContent={<Ad />}
      renderAds={renderAds}
      renderNoAd={(phone) => <PhoneAndTagsRoot phone={phone} noPadding={true} />}
    />
  );
};

export default FavoritesModalRoot;

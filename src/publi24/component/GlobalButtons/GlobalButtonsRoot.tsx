import React, {MouseEventHandler, useCallback, useEffect, useState} from 'react';
import GlobalButtons from "./GlobalButtons";
import {WWStorage} from "../../core/storage";
import FavoritesModalRoot from "./FavoritesModal/FavoritesModalRoot";
import PhoneSearchModalRoot from "./PhoneSearchModal/PhoneSearchModalRoot";
import SettingsModalRoot from "./SettingsModal/SettingsModalRoot";
import VersionHistoryModal from "../../../common/components/VersionHistoryModal/VersionHistoryModal";
import FeedbackModal from "../../../common/components/FeedbackModal/FeedbackModal";
import DonationModal from "../../../common/donations/DonationModal";
import {modalState} from "../../../common/modalState";
import {versionHistory} from "../../data/versionHistory";
import {versionUtils} from "../../../common/versionUtils";
import {renderer} from "../../core/renderer";
import NextVisibleAdButton from "./NextVisibleAdButton/NextVisibleAdButton";
import {IS_MOBILE_VIEW} from "../../../common/globals";
import {misc} from "../../core/misc";
import {utils} from "../../../common/utils";

type GlobalButtonsRootProps = {
};

const renderNextVisibleAd = WWStorage.isFindNextVisibleAd();

const GlobalButtonsRoot: React.FC<GlobalButtonsRootProps> = ({
}) => {
  const [isFavsOpen, setFavsOpen] = useState(false);
  const [isPhoneSearchOpen, setPhoneSearchOpen] = useState(false);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [isVersionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [isFeedbackOpen, setFeedbackOpen] = useState(false);
  const [isDonationOpen, setDonationOpen] = useState(false);
  const [isMenuOpen, setMenuOpen] = useState(false);
  const [favsCount, setFavsCount] = useState<number | null>(null);
  const [favsWithNoAdsCount, setFavsWithNoAdsCount] = useState<number | null>(null);
  const [hasNewVersion, setHasNewVersion] = useState(false);
  const [newVersions, setNewVersions] = useState<string[]>([]);

  useEffect(() => {
    const onFavsChanged = () => {
      const total = WWStorage.getFavorites().length;
      const noAds = WWStorage.getFavorites().filter(p => !WWStorage.getPhoneAds(p).length).length;
      setFavsCount(total - noAds);
      setFavsWithNoAdsCount(noAds);
    }
    onFavsChanged();
    WWStorage.onFavsChanged(onFavsChanged);
    return () => WWStorage.removeOnFavsChanged(onFavsChanged);
  }, []);

  useEffect(() => {
    if (modalState.consumeOpenIfType('favorites')) {
      setFavsOpen(true);
    }
  }, []);

  useEffect(() => {
    const currentVersion = versionHistory[0]?.version;
    const seenVersion = WWStorage.getVersionSeen();

    if (!seenVersion) {
      WWStorage.setVersionSeen(currentVersion);
      setHasNewVersion(false);
      return;
    }

    setHasNewVersion(versionUtils.getNewVersions(versionHistory, seenVersion).length > 0);
  }, []);

  const onFavsClick: MouseEventHandler = useCallback(() => setFavsOpen(true), []);
  const onSearchClick: MouseEventHandler = useCallback(() => setPhoneSearchOpen(true), []);
  const onSettingsClick: MouseEventHandler = useCallback(() => setSettingsOpen(true), []);
  const onFeedbackClick: MouseEventHandler = useCallback(() => setFeedbackOpen(true), []);
  const onDonationClick: MouseEventHandler = useCallback(() => setDonationOpen(true), []);
  const onVersionHistoryClick: MouseEventHandler = useCallback(() => {
    const seenVersion = WWStorage.getVersionSeen();
    const newVersionEntries = versionUtils.getNewVersions(versionHistory, seenVersion);

    setNewVersions(newVersionEntries.map(entry => entry.version));
    setVersionHistoryOpen(true);
    WWStorage.setVersionSeen(versionHistory[0]?.version);
    setHasNewVersion(false);
  }, []);
  const onMenuClick: MouseEventHandler = useCallback(() => setMenuOpen(prev => !prev), []);
  const onMenuClose = useCallback(() => setMenuOpen(false), []);
  const onTutorialClick: MouseEventHandler = useCallback(() => {
    renderer.renderInfo();
  }, []);
  const currentVersion = versionHistory[0]?.version;

  return (
    <>
      <GlobalButtons
        favsCount={favsCount}
        favsWithNoAdsCount={favsWithNoAdsCount}
        isMobile={IS_MOBILE_VIEW}
        isDark={misc.getPubliTheme() === 'dark'}
        onLogoClick={utils.openExtensionPage}
        onFavsClick={onFavsClick}
        onSearchClick={onSearchClick}
        onSettingsClick={onSettingsClick}
        onVersionHistoryClick={onVersionHistoryClick}
        onFeedbackClick={onFeedbackClick}
        onDonationClick={onDonationClick}
        onTutorialClick={onTutorialClick}
        onMenuClick={onMenuClick}
        isMenuOpen={isMenuOpen}
        onMenuClose={onMenuClose}
        hasNewVersion={hasNewVersion}
        currentVersion={currentVersion}
      />

      {renderNextVisibleAd && <NextVisibleAdButton/>}
      {isFavsOpen &&
        <FavoritesModalRoot onClose={() => setFavsOpen(false)}/>}
      {isPhoneSearchOpen &&
        <PhoneSearchModalRoot onClose={() => setPhoneSearchOpen(false)}/>}
      {isSettingsOpen &&
        <SettingsModalRoot onClose={() => setSettingsOpen(false)}/>}
      {isVersionHistoryOpen &&
        <VersionHistoryModal onClose={() => setVersionHistoryOpen(false)} versionHistory={versionHistory} newVersions={newVersions} variant="publi24" />}
      {isFeedbackOpen &&
        <FeedbackModal onClose={() => setFeedbackOpen(false)} />}
      {isDonationOpen &&
        <DonationModal onClose={() => setDonationOpen(false)} />}
    </>
  );
};

export default GlobalButtonsRoot;

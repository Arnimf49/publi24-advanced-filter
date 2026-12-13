import React, {MouseEventHandler, useCallback, useEffect, useState} from 'react';
import GlobalButtons from './GlobalButtons';
import {NimfomaneStorage} from '../../core/storage';
import FavoritesModalRoot from './FavoritesModal/FavoritesModalRoot';
import VersionHistoryModal from '../../../common/components/VersionHistoryModal/VersionHistoryModal';
import FeedbackModal from '../../../common/components/FeedbackModal/FeedbackModal';
import DonationModal from '../../../common/donations/DonationModal';
import SettingsModalRoot from './SettingsModal/SettingsModalRoot';
import {versionHistory} from '../../data/versionHistory';
import {versionUtils} from '../../../common/versionUtils';
import {IS_MOBILE_VIEW} from '../../../common/globals';
import {utils} from '../../../common/utils';
import {darkTheme} from '../../core/darkTheme';

type GlobalButtonsRootProps = {};

const GlobalButtonsRoot: React.FC<GlobalButtonsRootProps> = () => {
  const [isFavsOpen, setFavsOpen] = useState(false);
  const [isVersionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [isFeedbackOpen, setFeedbackOpen] = useState(false);
  const [isDonationOpen, setDonationOpen] = useState(false);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [isMenuOpen, setMenuOpen] = useState(false);
  const [favsCount, setFavsCount] = useState<number | null>(null);
  const [hasNewVersion, setHasNewVersion] = useState(false);
  const [newVersions, setNewVersions] = useState<string[]>([]);
  const [isDark, setIsDark] = useState(() => darkTheme.isEnabled());

  useEffect(() => darkTheme.onChange(setIsDark), []);

  useEffect(() => {
    const onFavsChanged = () => {
      const total = NimfomaneStorage.getFavorites().length;
      setFavsCount(total);
    }
    onFavsChanged();
    NimfomaneStorage.onFavsChanged(onFavsChanged);
    return () => NimfomaneStorage.removeOnFavsChanged(onFavsChanged);
  }, []);

  useEffect(() => {
    const currentVersion = versionHistory[0]?.version;
    const seenVersion = NimfomaneStorage.getVersionSeen();

    if (!seenVersion) {
      NimfomaneStorage.setVersionSeen(currentVersion);
      setHasNewVersion(false);
      return;
    }

    setHasNewVersion(versionUtils.getNewVersions(versionHistory, seenVersion).length > 0);
  }, []);

  const onFavsClick: MouseEventHandler = useCallback(() => setFavsOpen(true), []);
  const onFeedbackClick: MouseEventHandler = useCallback(() => setFeedbackOpen(true), []);
  const onDonationClick: MouseEventHandler = useCallback(() => setDonationOpen(true), []);
  const onSettingsClick: MouseEventHandler = useCallback(() => setSettingsOpen(true), []);
  const onVersionHistoryClick: MouseEventHandler = useCallback(() => {
    const seenVersion = NimfomaneStorage.getVersionSeen();
    const newVersionEntries = versionUtils.getNewVersions(versionHistory, seenVersion);

    setNewVersions(newVersionEntries.map(entry => entry.version));
    setVersionHistoryOpen(true);
    NimfomaneStorage.setVersionSeen(versionHistory[0]?.version);
    setHasNewVersion(false);
  }, []);
  const onMenuClick: MouseEventHandler = useCallback(() => setMenuOpen(prev => !prev), []);
  const onMenuClose = useCallback(() => setMenuOpen(false), []);
  const currentVersion = versionHistory[0]?.version;

  return (
    <>
      <GlobalButtons
        favsCount={favsCount}
        isMobile={IS_MOBILE_VIEW}
        isDark={isDark}
        onLogoClick={utils.openExtensionPage}
        onFavsClick={onFavsClick}
        onSettingsClick={onSettingsClick}
        onVersionHistoryClick={onVersionHistoryClick}
        onFeedbackClick={onFeedbackClick}
        onDonationClick={onDonationClick}
        onMenuClick={onMenuClick}
        isMenuOpen={isMenuOpen}
        onMenuClose={onMenuClose}
        hasNewVersion={hasNewVersion}
        currentVersion={currentVersion}
      />

      {isFavsOpen &&
        <FavoritesModalRoot onClose={() => setFavsOpen(false)}/>
      }
      {isVersionHistoryOpen &&
        <VersionHistoryModal onClose={() => setVersionHistoryOpen(false)} versionHistory={versionHistory} newVersions={newVersions} variant="nimfomane" />
      }
      {isFeedbackOpen &&
        <FeedbackModal onClose={() => setFeedbackOpen(false)} />
      }
      {isDonationOpen &&
        <DonationModal onClose={() => setDonationOpen(false)} />
      }
      {isSettingsOpen &&
        <SettingsModalRoot onClose={() => setSettingsOpen(false)}/>
      }
    </>
  );
}

export default GlobalButtonsRoot;

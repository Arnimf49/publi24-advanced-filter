import React, {MouseEventHandler, useEffect, useRef, useState} from 'react';
import styles from './GlobalButtons.module.scss';
import {StarIcon} from '../../../common/components/Icons/StarIcon';
import {MenuIcon} from '../../../common/components/Icons/MenuIcon';
import {HistoryIcon} from '../../../common/components/Icons/HistoryIcon';
import {FeedbackIcon} from '../../../common/components/Icons/FeedbackIcon';
import {DonationIcon} from '../../../common/components/Icons/DonationIcon';
import {SettingsIcon} from '../../../common/components/Icons/SettingsIcon';
import {P24faLogoLight} from '../../../common/components/Logo/P24faLogoLight';
import {P24faLogoDark} from '../../../common/components/Logo/P24faLogoDark';
import {NimfomaneStorage} from '../../core/storage';

type GlobalButtonsProps = {
  favsCount: number | null;
  isMobile: boolean;
  isDark: boolean;
  onLogoClick: () => void;
  onFavsClick: MouseEventHandler;
  onSettingsClick: MouseEventHandler;
  onVersionHistoryClick: MouseEventHandler;
  onFeedbackClick: MouseEventHandler;
  onDonationClick: MouseEventHandler;
  onMenuClick: MouseEventHandler;
  isMenuOpen: boolean;
  onMenuClose: () => void;
  hasNewVersion: boolean;
  currentVersion: string;
  isDemo?: boolean;
};

const GlobalButtons: React.FC<GlobalButtonsProps> =
({
  favsCount,
  isMobile,
  isDark,
  onLogoClick,
  onFavsClick,
  onSettingsClick,
  onVersionHistoryClick,
  onFeedbackClick,
  onDonationClick,
  onMenuClick,
  isMenuOpen,
  onMenuClose,
  hasNewVersion,
  currentVersion,
  isDemo = false,
}) => {
  const [isAnimating, setIsAnimating] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(isMobile);
  const [isCollapsed, setIsCollapsed] = useState(() => NimfomaneStorage.isGlobalButtonsCollapsed());
  const prevCountRef = useRef<null | number>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 979px)');
    const updateMobileViewport = () => setIsMobileViewport(isMobile || mediaQuery.matches);

    updateMobileViewport();
    mediaQuery.addEventListener('change', updateMobileViewport);

    return () => mediaQuery.removeEventListener('change', updateMobileViewport);
  }, [isMobile]);

  useEffect(() => {
    if (favsCount === null) {
      return;
    }

    if (prevCountRef.current === null) {
      prevCountRef.current = favsCount;
    }
    else if (prevCountRef.current !== favsCount) {
      prevCountRef.current = favsCount;
      setIsAnimating(true);
      setTimeout(() => setIsAnimating(false), 210);
    }
  }, [favsCount]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        const menuButton = document.querySelector('[data-wwid="menu-button"]');
        if (menuButton && menuButton.contains(target)) {
          return;
        }
        onMenuClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen, onMenuClose]);

  const onCollapseToggle = () => {
    const nextIsCollapsed = !isCollapsed;

    setIsCollapsed(nextIsCollapsed);
    NimfomaneStorage.setGlobalButtonsCollapsed(nextIsCollapsed);
  };

  const LogoComponent = isDark ? P24faLogoDark : P24faLogoLight;

  return (
    <div
      className={`${styles.globalButtonsContainer} ${isMobileViewport ? styles.mobileGlobalButtons : ''} ${isCollapsed ? styles.globalButtonsCollapsed : ''} ${isDemo ? styles.demoGlobalButtons : ''}`}
      data-wwdemo-collapsed={isDemo ? isCollapsed : undefined}
      data-wwdemo-mobile={isDemo ? isMobileViewport : undefined}
    >
      <div className={styles.logoWrapper}>
        <button
          type="button"
          className={styles.logoButton}
          title="Logo"
          aria-label="Logo"
        >
          <LogoComponent className={styles.logo} padding={false} onClick={onLogoClick}/>
        </button>
      </div>

      <button
        type="button"
        className={`${styles.menuButton} ${hasNewVersion ? styles.menuButtonNewVersion: ''}`}
        data-wwid="menu-button"
        data-wwanimating={hasNewVersion}
        title="Meniu"
        onClick={onMenuClick}
        aria-label="Menu"
      >
        <MenuIcon fill="#fff"/>
        {hasNewVersion && <span className={styles.newVersionBullet}/>}
      </button>

      {isMenuOpen && (
        <div ref={menuRef} className={styles.menuDropdown}>
          <div className={styles.menuArrow}/>
          <div className={styles.menuHeader}>
            <span className={styles.menuTitle}>Publi24 filtru avansat</span>
            <span className={styles.menuVersion}>v{currentVersion}</span>
          </div>
          <button
            type="button"
            className={`${styles.menuItem} ${hasNewVersion ? styles.menuItemNewVersion : ''}`}
            data-wwid="version-history-button"
            data-wwanimating={hasNewVersion}
            onClick={(e) => {
              onVersionHistoryClick(e);
              onMenuClose();
            }}
          >
            <HistoryIcon fill="currentColor"/>
            <span>Istoric verziuni</span>
            {hasNewVersion && <span className={styles.newVersionBullet}/>}
          </button>
          <button
            type="button"
            className={styles.menuItem}
            data-wwid="feedback-button"
            onClick={(e) => {
              onFeedbackClick(e);
              onMenuClose();
            }}
          >
            <FeedbackIcon fill="currentColor"/>
            <span>Feedback</span>
          </button>
          <button
            type="button"
            className={styles.menuItem}
            data-wwid="settings-button"
            onClick={(e) => {
              onSettingsClick(e);
              onMenuClose();
            }}
          >
            <SettingsIcon fill="currentColor"/>
            <span>Setări</span>
          </button>
          <button
            type="button"
            className={styles.menuItem}
            data-wwid="donation-button"
            onClick={(e) => {
              onDonationClick(e);
              onMenuClose();
            }}
          >
            <DonationIcon fill="currentColor"/>
            <span>Donații</span>
          </button>
        </div>
      )}

      <div className={styles.logoButtonBg}/>

      <button
        type="button"
        className={`${styles.savesButton} ${isAnimating ? styles.savesButtonAnimating : ''}`}
        data-wwid="favs-button"
        onClick={onFavsClick}
        title={'Favorite'}
      >
        <StarIcon className={styles.savesIcon}/>
        <span>
          {isMobileViewport
            ? <>{favsCount || 0}</>
            : <>Favorite {favsCount || 0}</>
          }
        </span>
      </button>

      <button
        type="button"
        className={`${styles.globalButtonsToggle} ${hasNewVersion && isCollapsed ? styles.globalButtonsToggleNewVersion : ''}`}
        onClick={onCollapseToggle}
        aria-expanded={!isCollapsed}
        aria-label={isCollapsed ? 'Afișează butoanele globale' : 'Ascunde butoanele globale'}
        title={isCollapsed ? 'Afișează butoanele globale' : 'Ascunde butoanele globale'}
      >
        <svg className={`${styles.globalButtonsToggleIcon} ${isCollapsed ? styles.globalButtonsToggleIconCollapsed : ''}`} viewBox="0 0 24 14" aria-hidden="true">
          <path d="M4 3L12 11L20 3" />
        </svg>
      </button>
    </div>
  );
};

export default GlobalButtons;

import React, {useState} from 'react';
import {presentationAsset} from '../presentationAsset';
import styles from './InstallPage.module.scss';

type Device = 'desktop' | 'android' | 'iphone';
type Browser = 'chrome' | 'firefox' | 'opera' | 'edge' | 'brave' | 'yandex' | 'orion';

interface DeviceOption {
  id: Device;
  label: string;
  description: string;
}

interface BrowserOption {
  id: Browser;
  label: string;
  recommended?: boolean;
}

interface InstallStep {
  title: React.ReactNode;
  detail?: React.ReactNode;
}

interface ActionLabelProps {
  english: string;
  romanian: string;
}

interface InstallationVideo {
  src: string;
  title: string;
  description: string;
}

const DEVICES: DeviceOption[] = [
  {
    id: 'desktop',
    label: 'Desktop',
    description: 'Windows, macOS sau Linux',
  },
  {
    id: 'android',
    label: 'Android',
    description: 'Telefon sau tabletă',
  },
  {
    id: 'iphone',
    label: 'iPhone',
    description: 'iPhone sau iPad',
  },
];

const DeviceIcon: React.FC<{device: Device}> = ({device}) => {
  if (device === 'desktop') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M21 2H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h7v2H8v2h8v-2h-2v-2h7c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H3V4h18v12z"/>
      </svg>
    );
  }

  if (device === 'android') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.463 11.463 0 0 0-8.94 0L5.65 5.67c-.19-.29-.58-.38-.87-.2-.28.18-.37.54-.22.83L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z"/>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" transform="translate(3 0) scale(0.046875)"/>
    </svg>
  );
};

const BROWSERS: Record<Device, BrowserOption[]> = {
  desktop: [
    {id: 'chrome', label: 'Chrome', recommended: true},
    {id: 'firefox', label: 'Firefox'},
    {id: 'opera', label: 'Opera'},
    {id: 'edge', label: 'Edge'},
    {id: 'brave', label: 'Brave'},
  ],
  android: [
    {id: 'yandex', label: 'Yandex Browser', recommended: true},
    {id: 'firefox', label: 'Firefox'},
  ],
  iphone: [
    {id: 'orion', label: 'Orion Browser', recommended: true},
  ],
};

const STORE_LINKS = {
  chrome: 'https://chromewebstore.google.com/detail/publi24-filtru-avansat/pigkjfndnpblohnmphgbmecaelefaedn?hl=ro',
  firefox: 'https://addons.mozilla.org/ro/firefox/addon/publi24-filtru-avansat/',
};

const INSTALLATION_VIDEOS: Record<string, InstallationVideo> = {
  firefox: {
    src: 'install-videos/install_firefox.mp4',
    title: 'Instalare în Firefox',
    description: 'Urmărește pașii în loc să îi parcurgi din instrucțiunile de mai sus.',
  },
  yandex: {
    src: 'install-videos/install_yandex.mp4',
    title: 'Instalare în Yandex Browser',
    description: 'Ghid video pentru instalarea extensiei pe Android.',
  },
  iphone: {
    src: 'install-videos/install_iphone.mp4',
    title: 'Instalare pe iPhone și iPad',
    description: 'Ghid video pentru activarea extensiilor Chrome în Orion Browser.',
  },
};

const getInitialDevice = (): Device => {
  if (typeof navigator === 'undefined') {
    return 'desktop';
  }

  const isAppleTouchDevice = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (isAppleTouchDevice) {
    return 'iphone';
  }

  if (/Android/.test(navigator.userAgent)) {
    return 'android';
  }

  return 'desktop';
};

const ActionLabel: React.FC<ActionLabelProps> = ({english, romanian}) => (
  <span className={styles.actionGroup}>
    <span className={styles.action}>{english}</span>
    <span aria-hidden="true">/</span>
    <span className={styles.action}>{romanian}</span>
  </span>
);

const InstallPage: React.FC = () => {
  const [device, setDevice] = useState<Device>(getInitialDevice);
  const [browser, setBrowser] = useState<Browser>(() => BROWSERS[getInitialDevice()][0].id);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const browserOptions = BROWSERS[device];
  const selectedBrowser = browserOptions.find((option) => option.id === browser) ?? browserOptions[0];
  const isFirefox = selectedBrowser.id === 'firefox';
  const storeLink = isFirefox ? STORE_LINKS.firefox : STORE_LINKS.chrome;
  const storeName = isFirefox ? 'Firefox Add-ons' : 'Chrome Web Store';
  const installationVideo = device === 'iphone'
    ? INSTALLATION_VIDEOS.iphone
    : device === 'android'
      ? INSTALLATION_VIDEOS[selectedBrowser.id]
      : undefined;

  const handleDeviceChange = (nextDevice: Device) => {
    setDevice(nextDevice);
    setBrowser(BROWSERS[nextDevice][0].id);
  };

  const handleVideoPlay = async () => {
    const video = videoRef.current;

    if (!video) {
      console.error('Installation video is not available');
      return;
    }

    const playPromise = video.play();

    if (document.fullscreenElement !== video && typeof video.requestFullscreen === 'function') {
      try {
        await video.requestFullscreen();
      } catch (error) {
        console.error('Failed to open installation video in fullscreen', error);
      }
    }

    try {
      await playPromise;
    } catch (error) {
      console.error('Failed to play installation video', error);
    }
  };

  const getSteps = (): InstallStep[] => {
    if (device === 'iphone') {
      return [
        {title: <>Descarcă <code>Orion Browser</code> din App Store</>},
        {
          title: <>Activează extensiile <code>Chrome</code> în <code>Orion</code></>,
          detail: <>Apasă pe meniul cu trei puncte, mergi la <code>Setări → Avansat</code> și activează <code>Chrome Extensions</code>.</>,
        },
        {
          title: <>Deschide pagina extensiei în <code>Orion</code></>,
          detail: <>Caută pe Google <code>publi24 filtru avansat chrome</code> și deschide rezultatul din <code>Chrome Web Store</code>.</>,
        },
        {
          title: <>Apasă pe <ActionLabel english="Add to Orion" romanian="Adaugă în Orion" /></>,
          detail: <>Dacă butonul nu apare, deschide meniul din stânga barei de URL și alege <code>Request Desktop Website</code>.</>,
        },
        {title: <>Accesează <code>Publi24</code> în <code>Orion</code> și folosește funcționalitățile noi</>},
      ];
    }

    if (device === 'android' && selectedBrowser.id === 'firefox') {
      return [
        {title: <>Descarcă <code>Firefox</code> din Google Play</>},
        {
          title: <>Deschide pagina extensiei în <code>Firefox</code></>,
          detail: <>Caută <code>publi filtru avansat firefox</code> și deschide rezultatul din <code>Firefox Add-ons</code>.</>,
        },
        {title: <>Apasă pe <ActionLabel english="Add to Firefox" romanian="Adăugați la Firefox" /></>},
        {title: <>Accesează <code>Publi24</code> în <code>Firefox</code> și folosește funcționalitățile noi</>},
      ];
    }

    if (device === 'android') {
      return [
        {title: <>Descarcă <code>Yandex Browser</code> din Google Play</>},
        {
          title: <>Deschide pagina extensiei în <code>Yandex Browser</code></>,
          detail: <>Caută <code>publi24 filtru avansat chrome</code> și deschide rezultatul din <code>Chrome Web Store</code>.</>,
        },
        {
          title: <>Apasă pe <ActionLabel english="Add to Chrome" romanian="Adaugă în Chrome" /></>,
          detail: <>Butonul este în partea dreaptă. Dacă nu îl vezi, micșorează pagina cu zoom out.</>,
        },
        {title: <>Accesează <code>Publi24</code> în <code>Yandex Browser</code> și folosește funcționalitățile noi</>},
      ];
    }

    if (isFirefox) {
      return [
        {title: <>Deschide <a className={styles.inlineLink} href={storeLink} target="_blank" rel="noreferrer">{storeName}</a> în browser-ul <code>Firefox</code></>},
        {title: <>Apasă pe <ActionLabel english="Add to Firefox" romanian="Adăugați la Firefox" /></>},
        {title: <>Accesează <code>Publi24</code> și folosește funcționalitățile noi</>},
      ];
    }

    return [
      {title: <>Deschide <a className={styles.inlineLink} href={storeLink} target="_blank" rel="noreferrer">{storeName}</a> în browser-ul <code>{selectedBrowser.label}</code></>},
      {title: <>Apasă pe <ActionLabel english="Add to Chrome" romanian="Adaugă în Chrome" /></>},
      ...(selectedBrowser.id === 'opera' ? [{
        title: 'Permite acces la Google',
        detail: <>După instalare, deschide setările extensiei în <code>Opera</code>, găsește extensia <code>Publi24 filtru avansat</code> și activează setarea <code>Allow access to search page results</code>.</>,
      }] : []),
      {title: <>Accesează <code>Publi24</code> în <code>{selectedBrowser.label}</code> și folosește funcționalitățile noi</>},
    ];
  };

  const steps = getSteps();

  return (
    <section className={styles.page} aria-labelledby="install-page-title">
      <div className={styles.intro}>
        <p className={styles.kicker}>✦ Instalare ✦</p>
         <h1 id="install-page-title">Alege cum vrei să folosești extensia</h1>
        <p className={styles.lede}>
          Alege dispozitivul și browserul în care vrei să folosești extensia și vei primi instrucțiuni exacte.
        </p>
      </div>

      <div className={styles.selectionGrid}>
        <div className={styles.selectorBlock}>
          <p className={styles.selectorLabel}>1 / Dispozitiv</p>
          <div className={styles.deviceOptions} role="group" aria-label="Alege dispozitivul">
            {DEVICES.map((option) => (
              <button
                className={`${styles.deviceOption}${device === option.id ? ` ${styles.selected}` : ''}`}
                key={option.id}
                type="button"
                aria-pressed={device === option.id}
                onClick={() => handleDeviceChange(option.id)}
              >
                <span className={styles.deviceIcon} aria-hidden="true">
                  <DeviceIcon device={option.id}/>
                </span>
                <span>
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
              </button>
            ))}
          </div>
        </div>

        {browserOptions.length > 1 && (
          <div className={styles.selectorBlock}>
            <p className={styles.selectorLabel}>2 / Browser</p>
            <div className={styles.browserOptions} role="group" aria-label="Alege browserul">
              {browserOptions.map((option) => (
                <button
                  className={`${styles.browserOption}${selectedBrowser.id === option.id ? ` ${styles.selected}` : ''}`}
                  key={option.id}
                  type="button"
                  aria-pressed={selectedBrowser.id === option.id}
                  onClick={() => setBrowser(option.id)}
                >
                  {option.label}
                  {option.recommended && <span className={styles.recommended}>recomandat</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className={styles.instructions}>
        <div className={styles.instructionsHeader}>
          <div>
            <p className={styles.selectorLabel}>Pașii tăi</p>
             <h2>Instalează în {selectedBrowser.label}</h2>
          </div>
        </div>

        <ol className={styles.steps}>
          {installationVideo && (
            <li className={`${styles.step} ${styles.videoStep}`}>
              <span className={styles.stepNumber}>00</span>
              <div>
                <strong>
                  <button className={styles.videoButton} type="button" onClick={handleVideoPlay}>
                    Vezi video
                  </button>
                  {' '}sau urmărește pașii de mai jos.
                </strong>
              </div>
            </li>
          )}
          {steps.map((step, index) => (
            <li className={styles.step} key={index}>
              <span className={styles.stepNumber}>{String(index + 1).padStart(2, '0')}</span>
              <div>
                <strong>{step.title}</strong>
                {step.detail && <p>{step.detail}</p>}
              </div>
            </li>
          ))}
        </ol>

        {installationVideo && (
          <aside className={styles.videoGuide} aria-labelledby="installation-video-title">
            <div className={styles.videoGuideCopy}>
              <p className={styles.selectorLabel}>Alternativă la pași</p>
              <h3 id="installation-video-title">{installationVideo.title}</h3>
              <p>{installationVideo.description}</p>
            </div>
            <video
              key={installationVideo.src}
              ref={videoRef}
              className={styles.video}
              controls
              autoPlay={false}
              playsInline
              preload="metadata"
              src={presentationAsset.getUrl(installationVideo.src)}
            >
              Browserul tău nu poate reda acest video.
            </video>
          </aside>
        )}

      </div>
    </section>
  );
};

export default InstallPage;

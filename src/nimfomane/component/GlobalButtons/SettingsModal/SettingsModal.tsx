import React, {useState} from 'react';
import ContentModal from '../../../../common/components/Modal/ContentModal';
import modalStyles from '../../../../common/components/Modal/ContentModal.module.scss';
import styles from './SettingsModal.module.scss';
import {SettingsIcon} from '../../../../common/components/Icons/SettingsIcon';

type SwitchProps = {
  isOn?: boolean;
  onClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
};

const Switch: React.FC<SwitchProps> = ({ isOn, onClick }) => (
  <div
    className={`${styles.switchContainer} ${isOn ? styles.switchOn : ''}`}
    onClick={onClick}
    role="switch"
    aria-checked={isOn}
  >
    <div className={styles.switchBall}></div>
  </div>
);

type SettingControlProps = {
  title: string;
  description?: string | React.ReactNode;
  isOn?: boolean;
  onToggle: () => void;
  dataWwid?: string;
};

const SettingControl: React.FC<SettingControlProps> = ({ title, description, isOn, onToggle, dataWwid }) => (
  <div
    className={modalStyles.formControl}
    data-wwid={dataWwid}
    onClick={onToggle}
  >
    <div className={modalStyles.formControlSwitch}>
      <Switch isOn={isOn}/>
    </div>
    <div className={modalStyles.formControlContent}>
      <div className={modalStyles.formControlTitle}>{title}</div>
      {description && (
        <div className={modalStyles.formControlDescription}>{description}</div>
      )}
    </div>
  </div>
);

export type NimfomaneSettingsData = {
  focusMode: boolean;
  darkMode: boolean;
};

type SettingsModalProps = {
  onClose: () => void;
  settings: NimfomaneSettingsData;
  onToggleFocusMode: () => void;
  onToggleDarkMode: () => void;
  handleExport: () => void;
  handleImport: () => Promise<void>;
  storageUsagePercent: number | null;
};

const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  settings,
  onToggleFocusMode,
  onToggleDarkMode,
  handleExport,
  handleImport,
  storageUsagePercent,
}) => {
  const [importMessage, setImportMessage] = useState<[string, string] | null>(null);

  const onImport = () => {
    setImportMessage(null);
    handleImport()
      .then(() => {
        setImportMessage([
          styles.successMessage,
          'Datele au fost importate cu succes. Reîncărcarea paginii imediat ..',
        ]);
        setTimeout(() => window.location.reload(), 4000);
      })
      .catch(error => {
        setImportMessage([
          styles.errorMessage,
          `Probleme cu import-ul: ${error instanceof Error ? error.message : 'eroare necunoscută'}`,
        ]);
      });
  };

  return (
    <ContentModal
      title={<><SettingsIcon fill="#fff"/> Setări</>}
      onClose={onClose}
      maxWidth={600}
    >
      <SettingControl
        title="Temă întunecată"
        description="Activează tema întunecată pentru forum și pentru elementele extensiei."
        isOn={settings.darkMode}
        onToggle={onToggleDarkMode}
        dataWwid="dark-mode-switch"
      />

      <SettingControl
        title="Mod focus"
        description="Când este activat, topicele ascunse anterior nu se vor mai afișa deloc pe pagina de listare. Util pentru a vedea numai ceea ce este nou sau încă neascuns."
        isOn={settings.focusMode}
        onToggle={onToggleFocusMode}
        dataWwid="focus-mode-switch"
      />

      <hr style={{opacity: 0.2, marginTop: '25px', marginBottom: '20px'}} />

      <h2 className={styles.header}>Transfer date</h2>
      <p className={styles.storageInfo}>
        Spațiu de stocare: <b>{storageUsagePercent === null ? 'n/a' : `${Math.floor(storageUsagePercent)}%`}</b> folosit.
      </p>
      {importMessage && <p className={`${importMessage[0]} ${styles.importMessage}`}>{importMessage[1]}</p>}
      <button onClick={handleExport} className={`${modalStyles.formPrimaryButton} ${styles.button}`}>↑ export</button>
      <button onClick={onImport} className={`${modalStyles.formPrimaryButton} ${styles.button}`}>↓ import</button>
    </ContentModal>
  );
};

export default SettingsModal;

import React, {useEffect, useState} from 'react';
import {toDataURL} from 'qrcode';
import Modal from '../components/Modal/Modal';
import styles from './DonationModal.module.scss';
import ErrorDisplay from '../components/ErrorDisplay/ErrorDisplay';

type DonationQrImageProps = {
  value: string;
  size?: number;
};

export const DonationQrImage: React.FC<DonationQrImageProps> = ({value, size = 220}) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;

    toDataURL(value, {
      margin: 1,
      width: size,
      errorCorrectionLevel: 'medium',
    })
      .then(url => {
        if (alive) {
          setDataUrl(url);
          setError(false);
        }
      })
      .catch(qrError => {
        console.error('Failed to generate donation QR code:', qrError);
        if (alive) {
          setError(true);
        }
      });

    return () => {
      alive = false;
    };
  }, [value, size]);

  if (error) {
    return <ErrorDisplay errorMessage="Codul QR nu a putut fi generat."/>;
  }

  if (!dataUrl) {
    return <div className={styles.qrPlaceholder} style={{width: size, height: size}}/>;
  }

  return (
    <img
      className={styles.qrImage}
      src={dataUrl}
      alt="Cod QR pentru adresa de donație"
      width={size}
      height={size}
      data-wwid="donation-qr-image"
    />
  );
};

type DonationQrModalProps = {
  value: string;
  onClose: () => void;
};

export const DonationQrModal: React.FC<DonationQrModalProps> = ({value, onClose}) => {
  return (
    <Modal close={onClose} dataWwid="donation-qr-modal">
      <div className={styles.qrModalOverlay}>
        <div className={styles.qrModalCard} onClick={event => event.stopPropagation()}>
          <button
            type="button"
            className={styles.qrModalClose}
            onClick={onClose}
            aria-label="Închide codul QR"
            data-wwid="donation-qr-close"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12"/>
              <path d="m18 6-12 12"/>
            </svg>
          </button>
          <DonationQrImage value={value} size={280}/>
          <p className={styles.qrModalHint}>Scanează codul QR.</p>
        </div>
      </div>
    </Modal>
  );
};

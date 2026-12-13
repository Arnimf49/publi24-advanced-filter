import React, {useEffect, useRef, useState} from 'react';
import styles from './DonationModal.module.scss';
import baseStyles from '../components/Modal/ContentModal.module.scss';
import {InlineLoader} from '../components/InlineLoader/InlineLoader';
import ErrorDisplay from '../components/ErrorDisplay/ErrorDisplay';
import {IS_MOBILE_VIEW} from '../globals';
import {utils} from '../utils';
import {donationsClient, type DonationPaymentMethod} from './donationsClient';
import {donationErrors} from './donationErrors';
import type {SavedDonationIntent} from './donationStorage';
import {DonationQrImage, DonationQrModal} from './DonationQr';

type DonationPendingProps = {
  saved: SavedDonationIntent;
  onCancelled: () => void;
  onSent: () => void;
};

type ConfirmAction = 'cancel' | 'sent' | null;

const PAYMENT_TABS: Array<{value: DonationPaymentMethod; label: string}> = [
  {value: 'rampnetwork', label: 'RampNetwork'},
  {value: 'revolut', label: 'Revolut'},
  {value: 'crypto-device', label: 'ATM Crypto'},
  {value: 'other', label: 'Altul'},
];

const CopyIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>
);

const QrIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7"/>
    <rect x="14" y="3" width="7" height="7"/>
    <rect x="3" y="14" width="7" height="7"/>
    <path d="M14 14h3v3h-3z"/>
    <path d="M21 14v3"/>
    <path d="M14 21h3"/>
    <path d="M21 21h-1"/>
  </svg>
);

const RampNetworkInstructions: React.FC<{networkLabel: string}> = ({networkLabel}) => {
  const steps = [
    <>Deschide <a className={styles.instructionLink} href="https://app.rampnetwork.com" target="_blank" rel="noreferrer">rampnetwork.app</a>.</>,
    <>Alege moneda prin care vrei să plătești, ex. <span className={styles.inlineCode}>RON</span>.</>,
    <>Introdu suma.</>,
    <>Alege <span className={styles.inlineCode}>{networkLabel}</span>.</>,
    <>Crează contul și verifică identitatea dacă folosești prima oară serviciul.</>,
    <>Copiază adresa de mai jos și introdu la <span className={styles.inlineCode}>Send to</span>.</>,
    <>Alege modul de plată.</>,
    <>Verifică taxele la <span className={styles.inlineCode}>Fees included</span> ca să înțelegi cât vei trimite de fapt.</>,
    <>Plătește.</>,
  ];

  return (
    <ol className={styles.instructions} data-wwid="donation-rampnetwork-instructions">
      {steps.map((step, index) => <li key={index}>{step}</li>)}
    </ol>
  );
};

const RevolutInstructions: React.FC<{networkLabel: string}> = ({networkLabel}) => {
  const steps = [
    <>Deschide Revolut și navighează la <span className={styles.inlineCode}>Crypto</span>.</>,
    <>Caută după <span className={styles.inlineCode}>{networkLabel}</span> în câmpul de sus.</>,
    <>Asigură-te că ai cât vrei să donezi, cumpără dacă trebuie.</>,
    <>Apasă pe <span className={styles.inlineCode}>Send</span> / <span className={styles.inlineCode}>Trimite</span>.</>,
    IS_MOBILE_VIEW
      ? <>Introdu adresa la care trebuie să trimiți (o găsești mai jos, cu buton de copiere și buton QR).</>
      : <>Apasă pe butonul de scanare QR cod din câmpul de căutare și scanează codul de mai jos, sau introdu manual prin copierea adresei.</>,
    <>Introdu cât vrei să donezi.</>,
    <>La trimitere apasă <span className={styles.inlineCode}>Nu, este altcuiva</span> la întrebarea <span className={styles.inlineCode}>Această adresă îți aparține?</span>.</>,
    <>La prenume introdu <span className={styles.inlineCode}>Dan</span>, la nume <span className={styles.inlineCode}>Luca</span>.</>,
    <>Pentru <span className={styles.inlineCode}>Portofel/bursă</span> alege <span className={styles.inlineCode}>Portofel necunoscut</span>.</>,
    <>Salvează și trimite.</>,
  ];

  return (
    <ol className={styles.instructions} data-wwid="donation-revolut-instructions">
      {steps.map((step, index) => <li key={index}>{step}</li>)}
    </ol>
  );
};

const DonationPending: React.FC<DonationPendingProps> = ({
  saved,
  onCancelled,
  onSent,
}) => {
  const [paymentMethod, setPaymentMethod] = useState<DonationPaymentMethod>(saved.paymentMethod);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const {intent} = saved;

  useEffect(() => {
    if (!error) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      errorRef.current?.scrollIntoView({block: 'center', behavior: 'smooth'});
    });

    return () => cancelAnimationFrame(frame);
  }, [error]);

  const handleCopy = async () => {
    const success = await utils.copyToClipboard(intent.recipient);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleCancel = async () => {
    if (confirmAction !== 'cancel') {
      setConfirmAction('cancel');
      return;
    }

    setIsCancelling(true);
    setError(null);
    setConfirmAction(null);

    const result = await donationsClient.cancelIntent(intent.publicId);
    if (!result.ok) {
      setError(donationErrors.getMessage(result.code, result.message));
      setIsCancelling(false);
      return;
    }

    onCancelled();
  };

  const handleSent = () => {
    if (confirmAction !== 'sent') {
      setConfirmAction('sent');
      return;
    }

    onSent();
  };

  const showInlineQr = !IS_MOBILE_VIEW;

  return (
    <>
      <div className={styles.pendingBody} data-wwid="donation-pending-screen">
        <p className={styles.pendingIntro}>
          Trimite cât <strong>{intent.asset}</strong> dorești pentru a face o donație.
        </p>

        <div className={styles.paymentTabs} role="tablist" aria-label="Metoda de plată">
          {PAYMENT_TABS.map(tab => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={paymentMethod === tab.value}
              className={`${styles.paymentTab} ${paymentMethod === tab.value ? styles.paymentTabActive : ''}`}
              data-wwid="donation-payment-tab"
              data-value={tab.value}
              onClick={() => setPaymentMethod(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className={styles.pendingContent} data-wwid="donation-pending-instructions" data-method={paymentMethod}>
          {paymentMethod === 'rampnetwork' && <RampNetworkInstructions networkLabel={intent.chain === 'bitcoin' ? 'Bitcoin' : 'Solana'}/>}
          {paymentMethod === 'revolut' && <RevolutInstructions networkLabel={intent.chain === 'bitcoin' ? 'Bitcoin' : 'Solana'}/>}

          <div className={styles.addressBlock}>
            <label className={baseStyles.formLabel} htmlFor="donation-address">Adresa de donație</label>
            <div className={styles.addressRow}>
              <input
                id="donation-address"
                type="text"
                readOnly
                className={`${baseStyles.formInput} ${styles.addressInput}`}
                value={intent.recipient}
                data-wwid="donation-address"
                onFocus={event => event.currentTarget.select()}
              />
              {IS_MOBILE_VIEW && (
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label="Arată codul QR"
                  title="Arată codul QR"
                  data-wwid="donation-qr-open"
                  onClick={() => setIsQrOpen(true)}
                >
                  <QrIcon/>
                </button>
              )}
              <button
                type="button"
                className={styles.copyButton}
                data-wwid="donation-copy-address"
                onClick={handleCopy}
              >
                <CopyIcon/>
                <span>{copied ? 'Copiat' : 'Copiază'}</span>
              </button>
            </div>

            {showInlineQr && (
              <div className={styles.qrBlock}>
                <DonationQrImage value={intent.recipient}/>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div ref={errorRef}>
            <ErrorDisplay errorMessage={error} dataWwId="donation-pending-error"/>
          </div>
        )}
      </div>

      <div className={`${baseStyles.formFooter} ${styles.intentFooter}`}>
        <button
          type="button"
          className={`${baseStyles.formSecondaryButton} ${styles.intentFooterButton}`}
          data-wwid="donation-cancel"
          disabled={isCancelling}
          onClick={handleCancel}
        >
          {isCancelling
            ? <InlineLoader color="#fff" trackColor="rgba(255,255,255,0.3)" size={16}/>
            : confirmAction === 'cancel' ? 'Ești sigur?' : 'Anulează'
          }
        </button>
        <button
          type="button"
          className={`${baseStyles.formPrimaryButton} ${styles.intentFooterButton}`}
          data-wwid="donation-sent"
          disabled={isCancelling}
          onClick={handleSent}
        >
          {confirmAction === 'sent' ? 'Ești sigur?' : 'Am trimis'}
        </button>
      </div>

      {isQrOpen && <DonationQrModal value={intent.recipient} onClose={() => setIsQrOpen(false)}/>}
    </>
  );
};

export default DonationPending;

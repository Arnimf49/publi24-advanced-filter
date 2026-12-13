import React, {useEffect, useRef, useState} from 'react';
import styles from './DonationModal.module.scss';
import baseStyles from '../components/Modal/ContentModal.module.scss';
import {InlineLoader} from '../components/InlineLoader/InlineLoader';
import ErrorDisplay from '../components/ErrorDisplay/ErrorDisplay';
import {donationsClient, type DonationPaymentMethod, type DonationChain, type DonationAssetSymbol, type DonationIntent} from './donationsClient';
import {donorName} from './donorName';
import {donationErrors} from './donationErrors';
import {RampNetworkIcon, BitcoinIcon, CryptoTerminalIcon, RevolutIcon, SolanaIcon} from './DonationChoiceIcons';

type DonationIntentFormProps = {
  savedName: string | null;
  onCancel: () => void;
  onCreated: (intent: DonationIntent, paymentMethod: DonationPaymentMethod, nameAlreadyDonor: boolean) => void;
};

type Choice<T extends string> = {
  value: T;
  title: string;
  description: React.ReactNode;
  icon: React.ReactNode;
};

const CHAINS: Array<Choice<DonationChain> & {asset: DonationAssetSymbol}> = [
  {
    value: 'solana',
    asset: 'SOL',
    title: 'Solana',
    description: 'Tranzacționare rapidă. Taxă de rețea mică, ex. 0,0015 RON.',
    icon: <SolanaIcon/>,
  },
  {
    value: 'bitcoin',
    asset: 'BTC',
    title: 'Bitcoin',
    description: 'Tranzacționare rapidă. Taxă de rețea mai mare, ex. 0,33 RON.',
    icon: <BitcoinIcon/>,
  },
];

const getPaymentMethods = (chain: DonationChain): Array<Choice<DonationPaymentMethod>> => {
  const transferFee = chain === 'bitcoin' ? '£3' : '£1';

  return [
    {
      value: 'rampnetwork',
      title: 'RampNetwork',
      description: (
        <>
          Cu transfer direct prin card debit online sau transfer bancar. Necesită verificare identitate. Nu necesită aplicație.{' '}
          <a className={baseStyles.formChoiceLink} href="https://support.rampnetwork.com/en/articles/892060-fees-and-exchange-rates-for-buying-crypto-and-topping-up" target="_blank" rel="noreferrer">
            Taxe variabile începând de la 1%.
          </a>{' '}+ taxă de rețea.
        </>
      ),
      icon: <RampNetworkIcon/>,
    },
    {
      value: 'revolut',
      title: 'Revolut',
      description: (
        <>
          În caz că ai deja Revolut.{' '}
          <a className={baseStyles.formChoiceLink} href="https://www.revolut.com/legal/exchangingcryptocurrenciespersonalfees/" target="_blank" rel="noreferrer">
            Taxe de cumpărare 1.49% - 10.58%.
          </a>{' '}
          Taxă de transfer {transferFee} + taxă de rețea.
        </>
      ),
      icon: <RevolutIcon/>,
    },
    {
      value: 'crypto-device',
      title: 'ATM Crypto',
      description: (
        <>
          Aparat de tranzacționare Crypto cu locație fizică. Plată cu cash. Fără verificare de identitate. Taxe în jur de 10% + taxă de rețea.{' '}
          <a className={baseStyles.formChoiceLink} href="https://www.bitomat.com/ro/map" target="_blank" rel="noreferrer">
            Vezi locații Bitomat.
          </a>
        </>
      ),
      icon: <CryptoTerminalIcon/>,
    },
    {
      value: 'other',
      title: 'Altul',
      description: 'Fără instrucțiuni specifice, numai adresa unde trebuie trimisă donația.',
      icon: null,
    },
  ];
};

const DUPLICATE_NAME_WARNING = 'Cineva deja a folosit acest nume pentru donație. Dacă nu tu ai fost în trecut atunci schimbă la ceva mai unic.';

const ChoiceGroup = <T extends string,>({
  title,
  choices,
  value,
  onChange,
  name,
}: {
  title: string;
  choices: Array<Choice<T>>;
  value: T;
  onChange: (value: T) => void;
  name: string;
}) => (
  <fieldset className={baseStyles.formChoiceGroup}>
    <legend className={`${baseStyles.formLabel} ${styles.choiceLegend}`}>{title}</legend>
    <div className={baseStyles.formChoiceGroup}>
      {choices.map(choice => (
        <label
          key={choice.value}
          className={`${baseStyles.formControl} ${baseStyles.formChoice} ${value === choice.value ? baseStyles.formChoiceSelected : ''}`}
          data-wwid={`donation-${name}-option`}
          data-value={choice.value}
        >
          <input
            type="radio"
            name={`donation-${name}`}
            value={choice.value}
            checked={value === choice.value}
            onChange={() => onChange(choice.value)}
          />
          <span className={baseStyles.formChoiceContent}>
            <span className={baseStyles.formChoiceTitle}>{choice.title}</span>
            <span className={baseStyles.formChoiceDescription}>{choice.description}</span>
          </span>
          {choice.icon && <span className={baseStyles.formChoiceIcon}>{choice.icon}</span>}
        </label>
      ))}
    </div>
  </fieldset>
);

const DonationIntentForm: React.FC<DonationIntentFormProps> = ({
  savedName,
  onCancel,
  onCreated,
}) => {
  const [chain, setChain] = useState<DonationChain>('solana');
  const [paymentMethod, setPaymentMethod] = useState<DonationPaymentMethod>('rampnetwork');
  const [name, setName] = useState(savedName ?? '');
  const [knowledgeDeadline, setKnowledgeDeadline] = useState(false);
  const [knowledgeNewForm, setKnowledgeNewForm] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [nameAlreadyDonor, setNameAlreadyDonor] = useState(!!savedName);
  const [isCheckingName, setIsCheckingName] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const aliveRef = useRef(true);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!error) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      errorRef.current?.scrollIntoView({block: 'center', behavior: 'smooth'});
    });

    return () => cancelAnimationFrame(frame);
  }, [error]);

  const normalizedName = donorName.normalizeForComparison(name);
  const savedNormalized = savedName ? donorName.normalizeForComparison(savedName) : null;
  const validationError = name.length > 0 ? donorName.getValidationError(name) : null;
  const isSavedName = !!savedNormalized && normalizedName === savedNormalized;

  useEffect(() => {
    if (!donorName.isValid(name)) {
      setIsCheckingName(false);
      setDuplicateWarning(null);
      setNameAlreadyDonor(isSavedName);
      return;
    }

    if (isSavedName) {
      setIsCheckingName(false);
      setDuplicateWarning(null);
      setNameAlreadyDonor(true);
      return;
    }

    setIsCheckingName(true);

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const entries = await donationsClient.checkDonorName(normalizedName);
        if (cancelled) {
          return;
        }

        const existing = entries[0] ?? null;
        setDuplicateWarning(existing ? DUPLICATE_NAME_WARNING : null);
        setNameAlreadyDonor(!!existing?.is_donor);
      } catch (checkError) {
        console.error('Failed to check donor name:', checkError);
        if (!cancelled) {
          setDuplicateWarning(null);
          setNameAlreadyDonor(false);
        }
      } finally {
        if (!cancelled) {
          setIsCheckingName(false);
        }
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [name, normalizedName, isSavedName]);

  const canContinue = donorName.isValid(name)
    && knowledgeDeadline
    && knowledgeNewForm
    && !isSubmitting;

  const handleSubmit = async () => {
    if (!canContinue) {
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const asset = CHAINS.find(choice => choice.value === chain)?.asset ?? 'SOL';
    let alreadyDonor = nameAlreadyDonor;

    if (!isSavedName) {
      setIsCheckingName(true);

      try {
        const entries = await donationsClient.checkDonorName(normalizedName);
        alreadyDonor = !!entries[0]?.is_donor;
      } catch (checkError) {
        console.error('Failed to re-check donor name before submission:', checkError);
      } finally {
        if (aliveRef.current) {
          setIsCheckingName(false);
        }
      }
    }

    if (!aliveRef.current) {
      return;
    }

    const result = await donationsClient.createIntent({
      chain,
      asset,
      donorName: donorName.normalize(name),
    });

    if (!aliveRef.current) {
      return;
    }

    if (!result.ok) {
      setError(donationErrors.getMessage(result.code, result.message));
      setIsSubmitting(false);
      return;
    }

    onCreated(result.data, paymentMethod, alreadyDonor);
  };

  return (
    <>
      <div className={styles.formBody} data-wwid="donation-intent-form">
        <div className={styles.infoNotice} data-wwid="donation-intent-info">
          Donațiile se fac prin crypto. Fiecare donație primește o adresă unică, prin derivate. Adresele respective nu sunt asociate public de extensie sau domeniu, astfel oferind un grad de confidențialitate. Continuă mai jos pentru a începe.
        </div>

        <ChoiceGroup
          title="Monedă crypto"
          name="chain"
          choices={CHAINS}
          value={chain}
          onChange={setChain}
        />

        <ChoiceGroup
          title="Trimis prin"
          name="payment-method"
          choices={getPaymentMethods(chain)}
          value={paymentMethod}
          onChange={setPaymentMethod}
        />

        <div className={baseStyles.formField}>
          <label className={baseStyles.formLabel} htmlFor="donation-donor-name">
            Nume <span className={baseStyles.formRequiredMark}>*</span>
          </label>
          <p className={baseStyles.formDescription}>Alege un nume prin care se va afișa contribuția ta.</p>
          <div className={`${styles.nameInputWrapper} ${isCheckingName ? styles.nameInputLoading : ''}`}>
            <input
              id="donation-donor-name"
              type="text"
              className={baseStyles.formInput}
              value={name}
              data-wwid="donation-name-input"
              placeholder="Numele tău"
              onChange={event => setName(event.target.value)}
              autoComplete="off"
            />
            {isCheckingName && (
              <span className={styles.nameInputLoader} data-wwid="donation-name-checking">
                <InlineLoader color="var(--donation-control-accent, #1177bb)" trackColor="var(--ww-input-border, #ccc)" size={14}/>
              </span>
            )}
          </div>
          {validationError && <ErrorDisplay errorMessage={validationError} dataWwId="donation-name-error"/>}
          {duplicateWarning && (
            <p className={`${baseStyles.formWarning} ${styles.nameWarning}`} data-wwid="donation-name-warning">{duplicateWarning}</p>
          )}
        </div>

        <div className={baseStyles.formCheckboxes}>
          <label className={baseStyles.formCheckboxRow}>
            <input
              type="checkbox"
              checked={knowledgeDeadline}
              data-wwid="donation-check-deadline"
              onChange={event => setKnowledgeDeadline(event.target.checked)}
            />
            <span><span className={baseStyles.formRequiredMark}>*</span> Am luat la cunoștință: că am până la 24 de ore să trimit donația, și extindere +6 ore în caz de întârzieri.</span>
          </label>
          <label className={baseStyles.formCheckboxRow}>
            <input
              type="checkbox"
              checked={knowledgeNewForm}
              data-wwid="donation-check-new-form"
              onChange={event => setKnowledgeNewForm(event.target.checked)}
            />
            <span><span className={baseStyles.formRequiredMark}>*</span> Am luat la cunoștință: nu voi mai trimite donații pe aceeași adresă după expirarea de 24 de ore, voi parcurge acest formular din nou dacă e cazul.</span>
          </label>
        </div>

        {error && (
          <div ref={errorRef}>
            <ErrorDisplay errorMessage={error} dataWwId="donation-intent-error"/>
          </div>
        )}
      </div>

      <div className={`${baseStyles.formFooter} ${styles.intentFooter}`}>
        <button
          type="button"
          className={`${baseStyles.formSecondaryButton} ${styles.intentFooterButton}`}
          data-wwid="donation-intent-cancel"
          onClick={onCancel}
        >
          Anulează
        </button>
        <button
          type="button"
          className={`${baseStyles.formPrimaryButton} ${styles.intentFooterButton}`}
          data-wwid="donation-intent-continue"
          disabled={!canContinue}
          onClick={handleSubmit}
        >
          {isSubmitting
            ? <InlineLoader color="#fff" trackColor="rgba(255,255,255,0.3)" size={16}/>
            : 'Continuare'
          }
        </button>
      </div>
    </>
  );
};

export default DonationIntentForm;

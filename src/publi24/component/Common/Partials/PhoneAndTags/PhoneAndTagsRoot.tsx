import React, {useEffect, useState} from 'react';
import {WWStorage} from "../../../../core/storage";
import PhoneAndTags from "./PhoneAndTags";
import {IS_MOBILE_VIEW} from "../../../../../common/globals";
import {misc} from "../../../../core/misc";

const randomizeWhatsappMessage = (message: string): string => {
  if (!WWStorage.isWhatsappMessageRandomizationEnabled() || !message) {
    return message;
  }

  const postfixes = [
    '', ' 🙂', ' 😃', ' 😉', ' 😌', ' 😎', ' ⭐', ' 🙏', ' 🌟',
    ' ,', ' -', ' _', ' \'', ' "', ' \\', ' *', ' #', ' ~', ' `', ' /',
  ];

  return message + postfixes[Math.floor(Math.random() * postfixes.length)];
};

type PhoneAndTagsRoot = {
  adId?: string,
  phone: string;
  expectedPhone?: string;
  noPadding?: boolean;
  children?: React.ReactNode;
};

const PhoneAndTagsRoot: React.FC<PhoneAndTagsRoot> = ({
 adId,
 phone,
 expectedPhone,
 noPadding = false,
 children,
}) => {
  const [whatsappMessage, setWhatsappMessage] = useState<string | null>(
    WWStorage.isWhatsappMessageEnabled()
      ? randomizeWhatsappMessage(WWStorage.getWhatsappMessage())
      : null
  );

  useEffect(() => {
    const handleSettingsChange = () => {
      setWhatsappMessage(
        WWStorage.isWhatsappMessageEnabled()
          ? randomizeWhatsappMessage(WWStorage.getWhatsappMessage())
          : null
      );
    };

    WWStorage.onSettingsChanged(handleSettingsChange);
    return () => WWStorage.removeOnSettingsChanged(handleSettingsChange);
  }, []);

  const age = (adId && WWStorage.getAdAge(adId)) || WWStorage.getPhoneAge(phone);
  const height = (adId && WWStorage.getAdHeight(adId)) || WWStorage.getPhoneHeight(phone);
  const weight = (adId && WWStorage.getAdWeight(adId)) || WWStorage.getPhoneWeight(phone);
  const bmi = height && weight
    ? Math.round(weight / Math.pow(height / 100, 2) * 10) / 10
    : undefined;
  const bmiWarn = bmi ? bmi <= 17 || bmi >= 23 : false;
  const ageWarn = age ? age > 35 : false;
  const firstSeen = WWStorage.getPhoneFirstSeen(phone);

  return (
    <PhoneAndTags
      noPadding={noPadding}
      phone={phone}
      isPhoneMismatch={!!expectedPhone && phone !== expectedPhone}
      isMobile={IS_MOBILE_VIEW}
      isDark={misc.getPubliTheme() === 'dark'}
      age={age}
      ageWarn={ageWarn}
      bmi={bmi}
      bmiWarn={bmiWarn}
      height={height}
      weight={weight}
      whatsappMessage={whatsappMessage}
      firstSeen={firstSeen}
    >
      {children}
    </PhoneAndTags>
  );
};

export default PhoneAndTagsRoot;

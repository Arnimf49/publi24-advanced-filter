import React, {FC, useCallback, useState} from "react";
import Modal from "../../../common/components/Modal/Modal";
import EscortImagesRoot from "../TopicImage/EscortImages/EscortImagesRoot";
import {PanelRoot} from "../Panel/PanelRoot";
import {IS_MOBILE_VIEW} from "../../../common/globals";

interface ProfilePanelProps {
  user: string;
  container: HTMLElement;
}

export const ProfilePanel: FC<ProfilePanelProps> = ({user, container}) => {
  const [isModalOpen, setImageModalOpen] = useState(false);

  const onShowImages = useCallback(() => setImageModalOpen(true), []);

  return (
    <>
      <PanelRoot
        escortUser={user}
        container={container}
        hideReasonLayout="horizontal"
        onShowImages={onShowImages}
        fullWidth
      />

      {isModalOpen && (
        <Modal close={() => setImageModalOpen(false)} mobileContentOverlay mobileResetScroll dataWwid="escort-image-modal">
          <EscortImagesRoot
            onClose={() => setImageModalOpen(false)}
            user={user}
            isMobile={IS_MOBILE_VIEW}
          />
        </Modal>
      )}
    </>
  );
};

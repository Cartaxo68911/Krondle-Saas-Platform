"use client";

import { useCallback, useEffect, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { KrModal, KrModalHeader, KrModalBody } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";
import { getCroppedAvatarFile } from "@/lib/cropImage";

type Props = {
  open: boolean;
  imageSrc: string;
  fileName?: string;
  onClose: () => void;
  onApply: (file: File, previewUrl: string) => void;
};

export default function StaffAvatarCropModal(props: Props) {
  const { open, imageSrc, fileName = "avatar.png", onClose, onApply } = props;

  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setBusy(false);
  }, [open, imageSrc]);

  const handleCropComplete = useCallback((_croppedArea: Area, croppedPixels: Area) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  async function handleApply() {
    if (!croppedAreaPixels || !imageSrc || busy) return;

    setBusy(true);
    try {
      const { file, previewUrl } = await getCroppedAvatarFile(
        imageSrc,
        croppedAreaPixels,
        fileName
      );
      onApply(file, previewUrl);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KrModal open={open} onClose={onClose} ariaLabel="Ajustar foto do colaborador" maxWidth={760}>
      <KrModalHeader
        title="Arraste a imagem para ajustar"
        right={
          <KrButton size="sm" variant="ghost" onClick={onClose} aria-label="Fechar">
            ✕
          </KrButton>
        }
      />

      <KrModalBody gutter={0}>
        <div className="krCrop">
          <div className="krCrop__viewport">
            {imageSrc ? (
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                objectFit="contain"
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={handleCropComplete}
              />
            ) : null}
          </div>

          <div className="krCrop__controls">
            <label className="krCrop__zoomRow">
              <span>Zoom</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                disabled={busy}
              />
            </label>

            <div className="krCrop__actions">
              <KrButton variant="default" type="button" onClick={onClose} disabled={busy}>
                Cancelar
              </KrButton>

              <KrButton variant="primary" type="button" onClick={handleApply} disabled={busy}>
                {busy ? "A preparar…" : "Aplicar"}
              </KrButton>
            </div>
          </div>
        </div>

        <style jsx>{`
          .krCrop {
            display: grid;
            min-height: 0;
          }

          .krCrop__viewport {
            position: relative;
            height: min(60vh, 440px);
            background: rgba(0, 0, 0, 0.38);
          }

          .krCrop__controls {
            display: grid;
            gap: 14px;
            padding: 14px 16px 16px;
            border-top: 1px solid var(--border);
            background: var(--panel);
          }

          .krCrop__zoomRow {
            display: grid;
            gap: 8px;
          }

          .krCrop__zoomRow span {
            font-size: 12px;
            font-weight: 800;
            color: var(--text);
          }

          .krCrop__zoomRow input[type="range"] {
            width: 100%;
          }

          .krCrop__actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            flex-wrap: wrap;
          }

          @media (max-width: 640px) {
            .krCrop__viewport {
              height: min(56vh, 380px);
            }

            .krCrop__actions {
              display: grid;
              grid-template-columns: 1fr 1fr;
            }
          }
        `}</style>
      </KrModalBody>
    </KrModal>
  );
}
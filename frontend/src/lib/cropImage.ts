"use client";

import type { Area } from "react-easy-crop";

function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

export async function getCroppedAvatarFile(
  imageSrc: string,
  pixelCrop: Area,
  fileName = "avatar.png"
): Promise<{ file: File; previewUrl: string }> {
  const image = await createImage(imageSrc);

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível preparar o canvas do crop.");
  }

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    size,
    size
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => {
      if (!value) {
        reject(new Error("Não foi possível gerar a imagem recortada."));
        return;
      }
      resolve(value);
    }, "image/png");
  });

  const finalFile = new File([blob], fileName.replace(/\.[^.]+$/, "") + ".png", {
    type: "image/png",
  });

  const previewUrl = URL.createObjectURL(blob);

  return { file: finalFile, previewUrl };
}
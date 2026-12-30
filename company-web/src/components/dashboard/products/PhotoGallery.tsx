"use client";

import Image from "next/image";
import { ImagePlus, Star, X } from "lucide-react";
import { useState } from "react";

export type Photo = {
  /** The stored address, or a local preview until the file is uploaded. */
  url: string;
  file?: File;
};

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 8 * 1024 * 1024;

const tool = "grid h-6 w-6 place-items-center rounded-md bg-white/95 text-gray-700 shadow hover:text-gray-900";

export function PhotoGallery({
  photos,
  onChange,
  onRejected,
  disabled,
}: {
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
  onRejected: (message: string) => void;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = photos[selected] ?? photos[0];

  function add(files: FileList | null) {
    const chosen = [...(files ?? [])];
    const usable = chosen.filter((f) => TYPES.includes(f.type) && f.size <= MAX_BYTES);
    if (usable.length < chosen.length) onRejected("Each photo must be a JPG, PNG or WEBP file of up to 8 MB.");
    onChange([...photos, ...usable.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  }

  function move(from: number, to: number) {
    const next = [...photos];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
    setSelected(to);
  }

  return (
    <section aria-label="Photos" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-[#f3eee7]">
        {shown ? (
          // Already sized by the image service, or a local preview.
          <Image src={shown.url} alt="" fill unoptimized loading="eager" className="object-contain" />
        ) : (
          <ImagePlus className="absolute inset-0 m-auto h-10 w-10 text-orange-300" />
        )}
      </div>

      <ul className="mt-3 grid grid-cols-4 gap-2">
        {photos.map((photo, index) => (
          <li
            key={photo.url}
            draggable={!disabled}
            onDragStart={() => setDragged(index)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragged !== null) move(dragged, index);
              setDragged(null);
            }}
            className="group relative"
          >
            <button
              type="button"
              onClick={() => setSelected(index)}
              aria-label={`Show photo ${index + 1}`}
              aria-pressed={photo === shown}
              className={`relative block aspect-square w-full overflow-hidden rounded-lg border-2 bg-[#f3eee7] ${photo === shown ? "border-orange-400" : "border-transparent"}`}
            >
              <Image src={photo.url} alt="" fill unoptimized className="object-contain" />
            </button>
            {index === 0 && <span className="pointer-events-none absolute bottom-1 left-1 rounded-md bg-gray-900 px-1.5 text-[10px] font-semibold text-white">Main</span>}
            {!disabled && (
              <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                {index > 0 && (
                  <button type="button" onClick={() => move(index, 0)} aria-label={`Set photo ${index + 1} as main`} title="Set as main" className={tool}>
                    <Star className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onChange(photos.filter((_, i) => i !== index));
                    setSelected(0);
                  }}
                  aria-label={`Remove photo ${index + 1}`}
                  title="Remove"
                  className={tool}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </li>
        ))}
        {!disabled && (
          <li>
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-xs font-semibold text-gray-600 focus-within:border-orange-400 hover:border-orange-300 hover:bg-orange-50">
              <ImagePlus className="h-5 w-5 text-orange-500" />
              Add
              <input
                type="file"
                multiple
                accept={TYPES.join(",")}
                aria-label="Add photos"
                className="sr-only"
                onChange={(e) => {
                  add(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </li>
        )}
      </ul>
    </section>
  );
}

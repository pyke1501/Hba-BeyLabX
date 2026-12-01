import { useLanguage } from '../i18n/Language';
import { useState } from 'react';
import { PART_IMAGES } from '../data/partImages';

export type PartImageSize = 'sm' | 'md' | 'lg';

const FRAME_CLASSES: Record<PartImageSize, { box: string; dim: number }> = {
  sm: { box: 'h-11 w-11 p-1 rounded', dim: 44 },
  md: { box: 'h-16 w-16 p-1.5 rounded', dim: 64 },
  lg: { box: 'h-24 w-24 p-2 rounded-md', dim: 96 },
};

export function PartImage({
  id,
  name,
  size = 'md',
  shape = 'square',
}: {
  id: string;
  name: string;
  size?: PartImageSize;
  shape?: 'square' | 'circle';
}) {
  return (
    <PartThumbnail
      key={`${id}-${size}-${shape}`}
      path={PART_IMAGES[id]}
      name={name}
      size={size}
      shape={shape}
    />
  );
}

function PartThumbnail({
  path,
  name,
  size,
  shape,
}: {
  path?: string;
  name: string;
  size: PartImageSize;
  shape: 'square' | 'circle';
}) {
  const { t: tr } = useLanguage();
  const [failed, setFailed] = useState(false);
  const { box, dim } = FRAME_CLASSES[size];
  const frameClass =
    shape === 'circle'
      ? box.replace(/\brounded(-md)?\b/, 'rounded-full')
      : box;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#D5CCB9] bg-[#E7E1D4] dark:border-[rgba(214,178,94,0.35)] dark:bg-[#1C1B18] ${frameClass}`}
    >
      {path && !failed ? (
        <img
          src={import.meta.env.BASE_URL + path}
          alt={name}
          width={dim}
          height={dim}
          loading="lazy"
          onError={() => setFailed(true)}
          className="block h-full w-full object-contain object-center"
        />
      ) : (
        <span className="text-center text-[10px] leading-tight text-slate-500 dark:text-slate-400">
          {tr("Chưa có ảnh")}
        </span>
      )}
    </span>
  );
}

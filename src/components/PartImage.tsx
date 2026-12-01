import { useState } from 'react';
import { PART_IMAGES } from '../data/partImages';

export type PartImageSize = 'sm' | 'md' | 'lg';

const FRAME_CLASSES: Record<PartImageSize, { box: string; dim: number }> = {
  sm: { box: 'h-11 w-11 p-1 rounded-md', dim: 44 },
  md: { box: 'h-16 w-16 p-1.5 rounded-lg', dim: 64 },
  lg: { box: 'h-24 w-24 p-2 rounded-xl', dim: 96 },
};

export function PartImage({
  id,
  name,
  size = 'md',
}: {
  id: string;
  name: string;
  size?: PartImageSize;
}) {
  return <PartThumbnail key={`${id}-${size}`} path={PART_IMAGES[id]} name={name} size={size} />;
}

function PartThumbnail({
  path,
  name,
  size,
}: {
  path?: string;
  name: string;
  size: PartImageSize;
}) {
  const [failed, setFailed] = useState(false);
  const { box, dim } = FRAME_CLASSES[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-slate-200/80 bg-slate-100 dark:border-[#2a303d] dark:bg-[#1f242e] ${box}`}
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
          Chưa có ảnh
        </span>
      )}
    </span>
  );
}

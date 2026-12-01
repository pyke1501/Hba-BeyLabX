import { CATALOGUE } from './parts';
export const PART_IMAGES: Readonly<Partial<Record<string,string>>> = Object.fromEntries(
  CATALOGUE.filter(row => row.image).map(row => [row.id, row.image!])
);

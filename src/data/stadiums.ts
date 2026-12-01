// Keep the saved values stable so existing matches, drafts, and Meta feeds still work.
export const STADIUM_LABELS = {
  'Takara Tomy Xtreme': 'Takara Tomy · Xtreme Stadium',
  'Hasbro Xtreme': 'Hasbro · Xtreme Battle Set',
  'Wide Xtreme': 'Takara Tomy · Wide Xtreme Stadium',
  'Double Xtreme': 'Takara Tomy · Double Xtreme Stadium',
  'Infinity Stadium': 'Takara Tomy · Infinity Stadium',
} as const;

export function stadiumLabel(value: string): string {
  return Object.prototype.hasOwnProperty.call(STADIUM_LABELS, value)
    ? STADIUM_LABELS[value as keyof typeof STADIUM_LABELS]
    : value;
}

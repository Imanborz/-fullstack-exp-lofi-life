// Perceptual volume curve: human hearing is roughly logarithmic, so a
// linear 0-100 slider feels "the same" across most of its range (50% linear
// gain is only -6dB). Mapping slider position v (0..1) to gain v^2.2 gives
// an even perceived change per step: 10% ≈ -44dB (clearly quiet),
// 25% ≈ -26dB, 50% ≈ -13dB (medium), 75% ≈ -5.5dB, 100% = 0dB (full).
export const perceptualGain = (volume01: number): number => {
  const v = Math.min(1, Math.max(0, volume01));
  return Math.pow(v, 2.2);
};

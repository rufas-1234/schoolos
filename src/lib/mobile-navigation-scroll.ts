const SCROLL_DIRECTION_THRESHOLD = 8;

export function getMobileNavigationCollapsedState(
  previousScrollY: number,
  currentScrollY: number,
): boolean | null {
  if (currentScrollY <= 0) return false;
  const distance = currentScrollY - previousScrollY;
  if (Math.abs(distance) < SCROLL_DIRECTION_THRESHOLD) return null;
  return distance > 0;
}

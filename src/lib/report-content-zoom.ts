export const MIN_REPORT_ZOOM = 1;
export const MAX_REPORT_ZOOM = 3;

export function clampReportZoom(scale: number) {
  return Math.min(MAX_REPORT_ZOOM, Math.max(MIN_REPORT_ZOOM, scale));
}

export function getPinchReportZoom(
  startScale: number,
  startDistance: number,
  currentDistance: number,
) {
  if (startDistance <= 0) return clampReportZoom(startScale);
  return clampReportZoom(startScale * currentDistance / startDistance);
}

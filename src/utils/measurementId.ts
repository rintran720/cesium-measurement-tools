/**
 * Generates a unique id for a measurement.
 * Used to manage and interact with measurements (e.g. hide preview by id).
 */
export function generateMeasurementId(): string {
  return `measure-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

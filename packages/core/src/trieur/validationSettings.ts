export type ValidationPath = 'express' | 'cerveau' | 'trieur';

export function teamValidationEnabled(
  orchestra: { trieurDataDir?: string; teamValidation?: boolean } | undefined,
): boolean {
  const dir = orchestra?.trieurDataDir?.trim();
  return Boolean(dir && orchestra?.teamValidation);
}

export function validationPathForHow(how: 'express' | 'ordre' | 'cerveau' | 'trieur'): ValidationPath {
  // Un ordre direct est lu par les règles, comme une règle express.
  return how === 'ordre' ? 'express' : how;
}

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const COMMON_PASSWORDS = new Set([
  "password", "123456", "12345678", "123456789", "1234567890",
  "qwerty", "qwertyuiop", "abc123", "111111", "000000",
  "senha", "senha123", "password1", "iloveyou", "admin",
  "letmein", "welcome", "monkey", "dragon", "mudar123",
  "brasil", "flamengo", "corinthians", "palmeiras",
]);

export type PasswordScore = 0 | 1 | 2 | 3 | 4;

export type PasswordCheck = {
  valid: boolean;
  errors: string[];
  score: PasswordScore;
  label: string;
};

const LABELS = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"] as const;

function lengthOf(value: string): number {
  return [...value].length;
}

function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/[0@]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/[4]/g, "a")
    .replace(/[5$]/g, "s")
    .replace(/[^a-z0-9]/g, "");
}

function isSequential(value: string): boolean {
  const chars = [...value];
  if (chars.length < 6) return false;

  let steps = 0;
  for (let i = 1; i < chars.length; i++) {
    const diff = chars[i].codePointAt(0)! - chars[i - 1].codePointAt(0)!;
    if (diff === 1 || diff === -1) steps++;
  }

  return steps / (chars.length - 1) > 0.8;
}

function estimateEntropy(password: string): number {
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/\d/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 33;

  const length = lengthOf(password);
  const unique = new Set(password).size;
  const effectiveLength = Math.min(length, unique * 2);

  return effectiveLength * Math.log2(pool || 1);
}

function scoreFromEntropy(bits: number): PasswordScore {
  if (bits < 45) return 0;
  if (bits < 60) return 1;
  if (bits < 75) return 2;
  if (bits < 95) return 3;
  return 4;
}

export function evaluatePassword(
  password: string,
  context: { username?: string; name?: string } = {},
): PasswordCheck {
  const errors: string[] = [];
  const length = lengthOf(password);

  if (length < PASSWORD_MIN_LENGTH) {
    errors.push(`A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`);
  }

  if (length > PASSWORD_MAX_LENGTH) {
    errors.push(`A senha deve ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`);
  }

  const simplified = normalizeForCompare(password);

  if (COMMON_PASSWORDS.has(password.toLowerCase()) ||
      COMMON_PASSWORDS.has(simplified)) {
    errors.push("Esta senha é muito comum. Escolha outra.");
  }

  if (new Set(password).size <= 2 && length > 0) {
    errors.push("A senha não pode ser formada por poucos caracteres repetidos.");
  }

  if (isSequential(password)) {
    errors.push("Evite sequências como 123456 ou abcdef.");
  }

  const personal = [context.username, ...(context.name?.split(/\s+/) ?? [])]
    .map((part) => normalizeForCompare(part ?? ""))
    .filter((part) => part.length >= 3);

  if (personal.some((part) => simplified.includes(part))) {
    errors.push("A senha não deve conter seu nome ou usuário.");
  }

  let score = scoreFromEntropy(estimateEntropy(password));

  if (errors.length > 0) score = Math.min(score, 2) as PasswordScore;

  return {
    valid: errors.length === 0,
    errors,
    score,
    label: LABELS[score],
  };
}
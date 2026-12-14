export type PasswordStrengthLevel = "empty" | "weak" | "medium" | "strong";

export interface PasswordRuleChecks {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
}

export interface PasswordEvaluation {
  checks: PasswordRuleChecks;
  passedCount: number;
  isValid: boolean;
  level: PasswordStrengthLevel;
  label: string;
}

/**
 * Política de cambio de contraseña en primer ingreso (mínimo 8 caracteres).
 */
export function evaluatePassword(password: string): PasswordEvaluation {
  const checks: PasswordRuleChecks = {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9\s]/.test(password),
  };

  const passedCount = Object.values(checks).filter(Boolean).length;
  const isValid = passedCount === 5;

  if (password.length === 0) {
    return {
      checks,
      passedCount: 0,
      isValid: false,
      level: "empty",
      label: "",
    };
  }

  if (isValid) {
    return {
      checks,
      passedCount,
      isValid: true,
      level: "strong",
      label: "Segura",
    };
  }

  if (passedCount >= 3 && password.length >= 6) {
    return {
      checks,
      passedCount,
      isValid: false,
      level: "medium",
      label: "Media segura",
    };
  }

  return {
    checks,
    passedCount,
    isValid: false,
    level: "weak",
    label: "Muy insegura",
  };
}

/**
 * Política estricta para modificación de contraseña desde Administración:
 * mínimo 12 caracteres entre mayúsculas, minúsculas, números y símbolos.
 * Niveles: Rojo ("No es segura"), Amarillo ("Segura pero débil"), Verde ("Segura").
 */
export function evaluateAdminEditPassword(
  password: string
): PasswordEvaluation {
  const checks: PasswordRuleChecks = {
    minLength: password.length >= 12,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9\s]/.test(password),
  };

  const passedCount = Object.values(checks).filter(Boolean).length;
  const isValid = passedCount === 5;

  if (password.length === 0) {
    return {
      checks,
      passedCount: 0,
      isValid: false,
      level: "empty",
      label: "",
    };
  }

  if (isValid) {
    return {
      checks,
      passedCount,
      isValid: true,
      level: "strong",
      label: "Segura",
    };
  }

  if (passedCount >= 3 && password.length >= 8) {
    return {
      checks,
      passedCount,
      isValid: false,
      level: "medium",
      label: "Segura pero débil",
    };
  }

  return {
    checks,
    passedCount,
    isValid: false,
    level: "weak",
    label: "No es segura",
  };
}

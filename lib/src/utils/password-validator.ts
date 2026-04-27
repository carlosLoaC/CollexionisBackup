/**
 * Password Validator - Ingeniero Nazi Standards
 * Enforces cryptographic-grade password policies
 * GDPR/CCPA compliant with breach detection
 */

import axios from 'axios';

// Password complexity rules (Ingeniero Nazi 0-tolerance)
const PASSWORD_RULES = {
  MIN_LENGTH: 8,
  MAX_LENGTH: 128,
  MIN_UPPERCASE: 1,
  MIN_LOWERCASE: 1,
  MIN_DIGITS: 1,
  MIN_SPECIAL_CHARS: 1,
} as const;

// Special characters whitelist (strict)
const ALLOWED_SPECIAL_CHARS = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/g;

// Common weak patterns (strict filter)
const WEAK_PATTERNS = [
  /^(.)\1+$/,  // All same character
  /^(123|234|345|456|567|678|789|890).*/, // Sequential numbers
  /^(abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz).*/, // Sequential letters
  /^(password|admin|user|root|test|demo).*?$/i, // Common words
  /^(1111|2222|3333|4444|5555|6666|7777|8888|9999|0000).*/, // Repeated digits
];

// Top 1000 weak passwords (subset, can be extended)
const COMMON_WEAK_PASSWORDS = new Set([
  'password', 'password1', 'password12345',
  '12345678', 'qwerty123', 'abc12345',
  'abc123456', 'admin123', 'letmein',
  '123456789', '987654321', 'iloveyou',
  'welcome123', 'monkey123', 'shadow123',
  'princess', 'qwerty', 'abc123', 'admin',
  'root', 'toor', '123123', 'admin1234',
  'password123', 'pass123', 'password1234',
  'welcome', 'monkey', 'dragon', 'master',
]);

export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
  strength: 'WEAK' | 'FAIR' | 'GOOD' | 'STRONG';
  entropyBits: number;
  meetsGDPR: boolean;
  hasBeenBreached?: boolean;
}

/**
 * Validate password against cryptographic standards
 * Returns detailed feedback on strength and compliance
 */
export async function validatePassword(
  password: string,
  checkBreaches: boolean = true,
): Promise<PasswordValidationResult> {
  const errors: string[] = [];

  // ========== LENGTH VALIDATION ==========
  if (!password || password.length === 0) {
    errors.push(`Password must not be empty`);
  } else if (password.length < PASSWORD_RULES.MIN_LENGTH) {
    errors.push(
      `Password must be at least ${PASSWORD_RULES.MIN_LENGTH} characters (got ${password.length})`,
    );
  } else if (password.length > PASSWORD_RULES.MAX_LENGTH) {
    errors.push(
      `Password must be at most ${PASSWORD_RULES.MAX_LENGTH} characters (got ${password.length})`,
    );
  }

  // ========== COMPLEXITY VALIDATION ==========
  const uppercase = password.match(/[A-Z]/g) || [];
  if (uppercase.length < PASSWORD_RULES.MIN_UPPERCASE) {
    errors.push(
      `Password must contain at least ${PASSWORD_RULES.MIN_UPPERCASE} uppercase letter (got ${uppercase.length})`,
    );
  }

  const lowercase = password.match(/[a-z]/g) || [];
  if (lowercase.length < PASSWORD_RULES.MIN_LOWERCASE) {
    errors.push(
      `Password must contain at least ${PASSWORD_RULES.MIN_LOWERCASE} lowercase letter (got ${lowercase.length})`,
    );
  }

  const digits = password.match(/\d/g) || [];
  if (digits.length < PASSWORD_RULES.MIN_DIGITS) {
    errors.push(
      `Password must contain at least ${PASSWORD_RULES.MIN_DIGITS} digit (got ${digits.length})`,
    );
  }

  const specialChars = password.match(ALLOWED_SPECIAL_CHARS) || [];
  if (specialChars.length < PASSWORD_RULES.MIN_SPECIAL_CHARS) {
    errors.push(
      `Password must contain at least ${PASSWORD_RULES.MIN_SPECIAL_CHARS} special character: !@#$%^&*()_+-=[]{}';:"\\|,.<>\/? (got ${specialChars.length})`,
    );
  }

  // ========== WEAK PATTERN DETECTION ==========
  for (const pattern of WEAK_PATTERNS) {
    if (pattern.test(password)) {
      errors.push(`Password contains weak pattern: ${pattern.source}`);
      break;
    }
  }

  // ========== COMMON PASSWORD CHECK ==========
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    errors.push(`Password is too common and has been widely compromised`);
  }

  // ========== BREACH DETECTION (Optional, GDPR compliance) ==========
  let hasBeenBreached = false;
  if (checkBreaches) {
    try {
      hasBeenBreached = await checkPasswordBreach(password);
      if (hasBeenBreached) {
        errors.push(
          `Password found in known security breaches (HaveIBeenPwned). Please choose a different password.`,
        );
      }
    } catch (err) {
      // Fail open: if API is down, don't block signup
      // But log for monitoring
      console.warn('Breach check failed (non-blocking):', err);
    }
  }

  // ========== ENTROPY CALCULATION ==========
  const entropyBits = calculateEntropy(password);

  // ========== STRENGTH DETERMINATION ==========
  let strength: PasswordValidationResult['strength'] = 'WEAK';
  if (
    password.length >= 12 &&
    uppercase.length >= 2 &&
    digits.length >= 2 &&
    specialChars.length >= 2 &&
    entropyBits >= 80
  ) {
    strength = 'STRONG';
  } else if (
    password.length >= 10 &&
    uppercase.length >= 1 &&
    digits.length >= 1 &&
    specialChars.length >= 1 &&
    entropyBits >= 60
  ) {
    strength = 'GOOD';
  } else if (
    password.length >= 8 &&
    uppercase.length >= 1 &&
    digits.length >= 1 &&
    specialChars.length >= 1
  ) {
    strength = 'FAIR';
  }

  // ========== RESULT COMPILATION ==========
  const isValid = errors.length === 0;

  return {
    isValid,
    errors,
    strength,
    entropyBits,
    meetsGDPR: isValid && !hasBeenBreached,
    hasBeenBreached: checkBreaches ? hasBeenBreached : undefined,
  };
}

/**
 * Check if password has been found in known breaches using HaveIBeenPwned API
 * Uses k-anonymity (sends only first 5 chars of SHA-1 hash)
 * GDPR/CCPA compliant: no full password sent over network
 */
async function checkPasswordBreach(password: string): Promise<boolean> {
  try {
    // Hash password with SHA-1 (required by HaveIBeenPwned k-anonymity model)
    const crypto = require('crypto');
    const sha1Hash = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
    const prefix = sha1Hash.substring(0, 5);
    const suffix = sha1Hash.substring(5);

    // Query HaveIBeenPwned with k-anonymity (only prefix)
    const response = await axios.get(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: {
        'User-Agent': 'Collexionis-Auth-Service/1.0',
      },
      timeout: 5000, // 5 second timeout
    });

    // Parse response: each line is "hash_suffix:breach_count"
    const lines = response.data.split('\r\n');
    for (const line of lines) {
      const [hashSuffix] = line.split(':');
      if (hashSuffix === suffix) {
        return true; // Password found in breaches
      }
    }

    return false; // Password not found
  } catch (error: unknown) {
    // Fail open: if API is unavailable, don't block user
    // Log for operational monitoring
    const axiosError = axios.isAxiosError(error) ? error : undefined;
    if (axiosError?.code === 'ECONNABORTED') {
      console.warn('HaveIBeenPwned API timeout (non-blocking)');
    } else {
      console.warn('Breach check error (non-blocking):', error);
    }
    return false;
  }
}

/**
 * Calculate Shannon entropy of password
 * Measures randomness and unpredictability
 * Returns bits of entropy (higher = stronger)
 */
function calculateEntropy(password: string): number {
  const charsetSize = calculateCharsetSize(password);
  if (charsetSize === 0) return 0;

  // Shannon entropy formula: log2(charset_size) * password_length
  return Math.log2(charsetSize) * password.length;
}

/**
 * Calculate effective character set size used in password
 */
function calculateCharsetSize(password: string): number {
  let size = 0;

  if (/[a-z]/.test(password)) size += 26;
  if (/[A-Z]/.test(password)) size += 26;
  if (/\d/.test(password)) size += 10;
  if (ALLOWED_SPECIAL_CHARS.test(password)) size += 32; // Approximate special char set

  return size;
}

/**
 * Get human-readable feedback for password strength
 */
export function getPasswordFeedback(result: PasswordValidationResult): string {
  if (result.isValid) {
    return `Password is ${result.strength} (${result.entropyBits.toFixed(1)} bits entropy)`;
  }
  return result.errors.join('; ');
}

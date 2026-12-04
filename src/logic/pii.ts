export interface MaskResult {
  maskedText: string;
  counts: {
    phones: number;
    ids: number;
    emails: number;
    total: number;
  };
}

export function maskPii(inputText: string): MaskResult {
  if (!inputText || typeof inputText !== 'string') {
    return {
      maskedText: '',
      counts: { phones: 0, ids: 0, emails: 0, total: 0 },
    };
  }

  let text = inputText;
  let phones = 0;
  let ids = 0;
  let emails = 0;

  // 1. Indian Phone Numbers first: (+91 )?[6-9] followed by 9 digits
  const phoneRegex = /(\+91[\s-]?)?[6-9]\d{9}\b/g;
  const phoneMatches = text.match(phoneRegex);
  if (phoneMatches) {
    phones = phoneMatches.length;
    text = text.replace(phoneRegex, '[PHONE_MASKED]');
  }

  // 2. Aadhaar-like 12-digit numeric IDs second: 4 digits, optional dash/space, 4 digits, optional dash/space, 4 digits
  const aadhaarRegex = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
  const idMatches = text.match(aadhaarRegex);
  if (idMatches) {
    ids = idMatches.length;
    text = text.replace(aadhaarRegex, '[ID_MASKED]');
  }

  // 3. Emails third
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emailMatches = text.match(emailRegex);
  if (emailMatches) {
    emails = emailMatches.length;
    text = text.replace(emailRegex, '[EMAIL_MASKED]');
  }

  return {
    maskedText: text,
    counts: {
      phones,
      ids,
      emails,
      total: phones + ids + emails,
    },
  };
}

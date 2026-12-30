const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const anonymizeText = (text = '', candidateName = '') => {
  let clean = String(text || '');
  // Redact email addresses
  clean = clean.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]');
  // Redact phone numbers
  clean = clean.replace(/(\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/g, '[REDACTED_PHONE]');
  // Redact social profile handles (with or without protocol)
  clean = clean.replace(/(?:https?:\/\/)?(?:www\.)?(linkedin\.com|github\.com|twitter\.com|x\.com)\/[^\s),;]+/gi, '[REDACTED_PROFILE_URL]');
  // Redact candidate name tokens using word boundaries to avoid corrupting unrelated words
  if (candidateName) {
    candidateName
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 1)
      .forEach((part) => {
        clean = clean.replace(new RegExp(`\\b${escapeRegExp(part)}\\b`, 'gi'), '[CANDIDATE]');
      });
  }
  // Redact DOB / Date of Birth with date value
  clean = clean.replace(/\b(?:DOB|Date of Birth)\s*[:\-]?\s*\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/gi, '[REDACTED_PII]');
  // Redact demographic / protected attribute indicators
  clean = clean.replace(
    /\b(?:Mr|Mrs|Ms|Miss|Mx)\b\.?|\b(?:Male|Female|Non-Binary|DOB|Date of Birth|Age\s*:?\s*\d{2}|Married|Single|Marital Status|Nationality|Religion|Ethnicity|Gender)\b/gi,
    '[REDACTED_PII]'
  );
  return clean;
};

module.exports = { anonymizeText };
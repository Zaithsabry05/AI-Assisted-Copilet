const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');

const COMMON_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Node.js', 'Express', 'MongoDB', 'PostgreSQL', 'MySQL',
  'Python', 'Django', 'FastAPI', 'Java', 'Spring Boot', 'Docker', 'Kubernetes', 'AWS', 'Azure',
  'GCP', 'Git', 'CI/CD', 'REST', 'GraphQL', 'Tailwind', 'HTML', 'CSS', 'Redux', 'Next.js',
  'Machine Learning', 'NLP', 'SQL', 'Agile', 'Scrum', 'Testing', 'Jest', 'Playwright', 'Figma'
];

const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasSkillMatch = (text = '', skill = '') => {
  const cleanSkill = String(skill || '').trim();
  if (!cleanSkill) return false;
  const pattern = new RegExp(`(?<![a-z0-9])${escapeRegExp(cleanSkill)}(?![a-z0-9])`, 'i');
  return pattern.test(String(text || ''));
};

const extractYearsOfExperience = (text = '') => {
  const str = String(text || '');
  const expMatch =
    str.match(/(\d+)\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:experience|exp)?/i) ||
    str.match(/experience\s*[:\-]?\s*(\d+)\+?\s*(?:years?|yrs?)/i);
  return expMatch ? Math.min(40, Math.max(0, parseInt(expMatch[1], 10))) : 0;
};

const parsePDFBuffer = async (buffer) => {
  if (!buffer || buffer.length === 0) {
    const err = new Error('Uploaded CV file is empty.');
    err.statusCode = 400;
    throw err;
  }
  const parser = new PDFParse({ data: buffer });
  try {
    const data = await parser.getText();
    return (data?.text || '')
      .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } catch (err) {
    const parseErr = new Error('Unable to extract text from PDF CV. Please upload a valid, non-corrupted PDF.');
    parseErr.statusCode = 400;
    throw parseErr;
  } finally {
    await parser.destroy().catch(() => {});
  }
};

const parseDOCXBuffer = async (buffer) => {
  if (!buffer || buffer.length === 0) {
    const err = new Error('Uploaded CV file is empty.');
    err.statusCode = 400;
    throw err;
  }
  try {
    const result = await mammoth.extractRawText({ buffer });
    return (result?.value || '').replace(/\s+/g, ' ').trim();
  } catch (err) {
    const parseErr = new Error('Unable to extract text from DOCX CV. Please upload a valid, non-corrupted DOCX.');
    parseErr.statusCode = 400;
    throw parseErr;
  }
};

const parseCVFile = async (filePath) => {
  const buffer = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const text = ext === '.docx' ? await parseDOCXBuffer(buffer) : await parsePDFBuffer(buffer);
  if (!text || !text.trim()) {
    const emptyErr = new Error('Uploaded CV contains no readable text. Please upload a text-based PDF or DOCX.');
    emptyErr.statusCode = 400;
    throw emptyErr;
  }
  return text;
};

// Preserved alias for existing callers
const parseCVFromPDF = async (filePath) => parseCVFile(filePath);

const extractStructuredCVInfo = (rawText = '') => {
  const text = String(rawText || '');
  const skills = COMMON_SKILLS.filter((skill) => hasSkillMatch(text, skill));

  const experienceYears = extractYearsOfExperience(text);

  let education = 'Not specified';
  if (/\b(?:ph\.?d\.?|doctorate)\b/i.test(text)) education = 'Doctorate / PhD';
  else if (/\b(?:m\.?sc\.?|master'?s(?:\s+degree)?|mba|m\.?eng\.?|m\.?tech\.?)\b/i.test(text)) education = "Master's Degree";
  else if (/\b(?:b\.?sc\.?|bachelor'?s(?:\s+degree)?|b\.?eng\.?|b\.?tech\.?|b\.?a\.?|undergraduate)\b/i.test(text)) education = "Bachelor's Degree";
  else if (/\b(?:diploma|associate(?:'s)?\s+degree)\b/i.test(text)) education = 'Diploma / Associate';

  const summary = text.slice(0, 260) + (text.length > 260 ? '...' : '');
  return { skills, experienceYears, education, summary };
};

module.exports = { COMMON_SKILLS, parseCVFromPDF, parseCVFile, extractStructuredCVInfo, hasSkillMatch, extractYearsOfExperience };
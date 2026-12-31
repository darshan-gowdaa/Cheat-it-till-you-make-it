import fs from 'node:fs';
import path from 'node:path';
import type { StructuredJobFacts, StructuredProfileFacts } from './types';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your',
  'are', 'was', 'were', 'been', 'being', 'about', 'into', 'over', 'such', 'also',
  'more', 'than', 'some', 'only', 'using', 'used', 'work', 'working', 'team',
  'role', 'you', 'our', 'their', 'they', 'them', 'who', 'what', 'when', 'where',
  'which', 'how', 'can', 'may', 'must', 'should', 'able', 'strong', 'good',
  'experience', 'years', 'year', 'including', 'across', 'within', 'based',
]);

export function tokenizeKeywords(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-/\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[^a-z0-9]+|[^a-z0-9+#]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return Array.from(new Set(tokens));
}

export async function extractTextFromFile(filePath: string): Promise<string> {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    const buffer = fs.readFileSync(filePath);
    try {
      const pdfParse = require('pdf-parse') as ((b: Buffer) => Promise<{ text: string }>) | { default?: (b: Buffer) => Promise<{ text: string }> };
      const fn = typeof pdfParse === 'function' ? pdfParse : pdfParse.default;
      if (fn) {
        const res = await fn(buffer);
        if (res?.text?.trim()) return res.text.trim();
      }
    } catch {
      // Fallback to raw UTF-8 slice if pdf-parse fails in a trimmed env
    }
    return buffer.toString('utf8').replace(/[^\x20-\x7E\n\r\t]/g, ' ').trim();
  }
  if (ext === '.docx') {
    try {
      const mammoth = require('mammoth') as { extractRawText: (o: { path: string }) => Promise<{ value: string }> };
      const res = await mammoth.extractRawText({ path: filePath });
      return (res?.value ?? '').trim();
    } catch {
      return fs.readFileSync(filePath, 'utf8').replace(/[^\x20-\x7E\n\r\t]/g, ' ').trim();
    }
  }
  return fs.readFileSync(filePath, 'utf8').trim();
}

export interface TextChunk {
  title: string;
  content: string;
  nodeType: string;
  keywords: string[];
}

export function chunkDocument(rawText: string, maxChars = 900): TextChunk[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const paragraphs = normalized.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: TextChunk[] = [];
  let buf = '';
  let heading = 'Overview';

  const flush = () => {
    const trimmed = buf.trim();
    if (!trimmed) return;
    chunks.push({
      title: heading,
      content: trimmed,
      nodeType: 'chunk',
      keywords: tokenizeKeywords(`${heading} ${trimmed}`).slice(0, 40),
    });
    buf = '';
  };

  for (const para of paragraphs) {
    const firstLine = para.split('\n')[0]?.trim() ?? '';
    const isHeading =
      firstLine.length > 0 &&
      firstLine.length <= 64 &&
      /^(experience|work experience|education|skills|technical skills|projects|summary|certifications|achievements|requirements|qualifications|responsibilities|about the role|compensation|benefits)\b/i.test(
        firstLine.replace(/[:#*_\-]+/g, '').trim(),
      );
    if (isHeading) {
      flush();
      heading = firstLine.replace(/[:#*_]+/g, '').trim();
    }
    if (buf.length + para.length + 2 > maxChars && buf.length > 0) {
      flush();
    }
    buf += (buf ? '\n\n' : '') + para;
  }
  flush();
  return chunks;
}

const KNOWN_SKILLS = [
  'typescript', 'javascript', 'python', 'java', 'go', 'golang', 'rust', 'c++', 'c#',
  'react', 'next.js', 'nextjs', 'vue', 'angular', 'node.js', 'nodejs', 'express', 'nestjs',
  'graphql', 'rest', 'grpc', 'sql', 'postgresql', 'postgres', 'mysql', 'mongodb', 'redis',
  'elasticsearch', 'sqlite', 'aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform',
  'ci/cd', 'github actions', 'git', 'linux', 'electron', 'tailwind', 'css', 'html',
  'pytorch', 'tensorflow', 'llm', 'rag', 'embeddings', 'machine learning', 'mlops',
  'distributed systems', 'microservices', 'kafka', 'rabbitmq', 'system design', 'swift', 'kotlin',
];

export function extractSkillsHeuristic(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (re.test(lower)) found.push(skill);
  }
  return Array.from(new Set(found));
}

export function calculateTotalExperienceYears(text: string): number {
  const explicit = text.match(/(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience/i);
  if (explicit) return Number(explicit[1]);
  const ranges = Array.from(text.matchAll(/\b(20\d{2}|19\d{2})\s*[-–—to]+\s*(20\d{2}|19\d{2}|present|current|now)\b/gi));
  const currentYear = new Date().getFullYear();
  let totalMonths = 0;
  for (const m of ranges) {
    const start = Number(m[1]);
    const endRaw = m[2].toLowerCase();
    const end = /present|current|now/.test(endRaw) ? currentYear : Number(endRaw);
    if (end >= start && end - start <= 45) totalMonths += Math.max(6, (end - start) * 12);
  }
  if (totalMonths > 0) return Math.round((totalMonths / 12) * 10) / 10;
  return 0;
}

export function parseResumeHeuristic(rawText: string): StructuredProfileFacts {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const name = lines[0] && lines[0].length <= 60 && !/@|http/i.test(lines[0]) ? lines[0] : undefined;
  const email = rawText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  const roleLine = lines.slice(1, 5).find((l) => l.length > 3 && l.length <= 80 && !/@|http|\d{3}[-.\s]\d{3}/i.test(l));
  const skills = extractSkillsHeuristic(rawText);
  const bullets = lines
    .filter((l) => /^[-•*]\s+/.test(l))
    .map((l) => l.replace(/^[-•*]\s+/, '').trim())
    .filter((l) => l.length >= 15);
  const achievements = bullets.filter((b) => /\d+%|\$\d+|\b(increased|reduced|improved|led|launched|built|scaled|saved|shipped)\b/i.test(b)).slice(0, 12);

  const experience = [];
  for (const line of lines) {
    const m = line.match(/^(.{2,60}?)\s+(?:at|@|\||—|-)\s+(.{2,50}?)(?:\s*\((20\d{2}|19\d{2}).*\)|\s+(20\d{2}|19\d{2}).*)?$/i);
    if (m && /(engineer|developer|manager|designer|lead|architect|analyst|scientist|product|intern|director|consultant|specialist)/i.test(m[1])) {
      experience.push({
        role: m[1].trim(),
        company: m[2].trim(),
      });
    }
    if (experience.length >= 8) break;
  }

  return {
    name,
    role: roleLine,
    headline: roleLine,
    email,
    summary: lines.slice(0, 6).join(' ').slice(0, 400),
    totalExperienceYears: calculateTotalExperienceYears(rawText),
    experience,
    skills,
    skills_flat: skills,
    achievements,
    certifications: [],
    _extraction_mode: 'heuristic',
  };
}

export function parseJobDescriptionHeuristic(rawText: string): StructuredJobFacts {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const titleLine = lines.find((l) => l.length >= 4 && l.length <= 90 && /(engineer|developer|manager|designer|lead|architect|analyst|scientist|product|director|specialist|sre|devops)/i.test(l)) ?? lines[0];
  const companyMatch = rawText.match(/(?:company|organization|about)\s*[:\-]?\s*([A-Z][A-Za-z0-9&.,' \-]{1,40})/)
    ?? rawText.match(/(?:join|at)\s+([A-Z][A-Za-z0-9&.'\-]{1,35})(?:\s+as\b|\s+we\b|[.,!])/);
  const compMatch = rawText.match(/(?:\$|€|£|₹)\s?\d[\d,]*(?:\.\d+)?\s*[kKmM]?\s*(?:[-–—to]+\s*(?:\$|€|£|₹)?\s?\d[\d,]*(?:\.\d+)?\s*[kKmM]?)?/);
  const requirements = lines
    .filter((l) => /^[-•*\d.)]+\s+/.test(l))
    .map((l) => l.replace(/^[-•*\d.)]+\s+/, '').trim())
    .filter((l) => l.length >= 12 && l.length <= 280)
    .slice(0, 25);

  return {
    title: titleLine?.slice(0, 90),
    role: titleLine?.slice(0, 90),
    company: companyMatch?.[1]?.trim(),
    summary: rawText.slice(0, 450),
    requirements,
    preferredSkills: extractSkillsHeuristic(rawText),
    compensation: compMatch?.[0],
    _extraction_mode: 'heuristic',
  };
}

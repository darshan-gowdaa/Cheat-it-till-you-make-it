export enum DocType {
  RESUME = 'resume',
  JD = 'job_description',
}

export interface ExperienceItem {
  role?: string;
  company?: string;
  startDate?: string;
  endDate?: string;
  durationMonths?: number;
  summary?: string;
  highlights?: string[];
  technologies?: string[];
}

export interface EducationItem {
  degree?: string;
  institution?: string;
  year?: string;
}

export interface ProjectItem {
  name?: string;
  description?: string;
  technologies?: string[];
  url?: string;
}

export interface StructuredProfileFacts {
  name?: string;
  role?: string;
  headline?: string;
  summary?: string;
  email?: string;
  location?: string;
  totalExperienceYears?: number;
  experience?: ExperienceItem[];
  education?: EducationItem[];
  projects?: ProjectItem[];
  skills?: string[];
  skills_flat?: string[];
  achievements?: string[];
  certifications?: string[];
  _extraction_mode?: 'heuristic' | 'llm' | string;
  [k: string]: unknown;
}

export interface StructuredJobFacts {
  title?: string;
  role?: string;
  company?: string;
  location?: string;
  seniority?: string;
  summary?: string;
  requirements?: string[];
  preferredSkills?: string[];
  responsibilities?: string[];
  compensation?: string;
  url?: string;
  _extraction_mode?: 'heuristic' | 'llm' | string;
  [k: string]: unknown;
}

export interface KnowledgeDocumentRow {
  id: number;
  type: DocType | string;
  source_uri: string;
  raw_text: string;
  structured_data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyDossier {
  company: string;
  normalizedCompany: string;
  summary: string;
  overview?: string;
  culture?: string[];
  products?: string[];
  interviewTips?: string[];
  sources?: Array<{ title?: string; url?: string; snippet?: string }>;
  updatedAt: string;
  cached?: boolean;
  [k: string]: unknown;
}

export interface RoleInsightRequirement {
  id: string;
  text: string;
  category: 'technical' | 'experience' | 'domain' | 'soft' | 'education' | 'other';
  priority: 'high' | 'medium' | 'low';
  mandatory: boolean;
  status: 'matched' | 'partial' | 'gap' | 'needs_clarification';
  score: number;
  evidence?: string;
  evidenceId?: string;
  gapNote?: string;
  clarificationQuestion?: string;
  clarificationAnswer?: string;
  userNote?: string;
}

export interface RoleInsightReport {
  id: string;
  createdAt: string;
  updatedAt: string;
  resumeName: string;
  jdTitle: string;
  jdCompany: string;
  jobUrl?: string;
  overallScore: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  requirements: RoleInsightRequirement[];
  outdated: boolean;
  outdatedReasons: string[];
  sourceHashes?: { resumeHash?: string; jdHash?: string };
}

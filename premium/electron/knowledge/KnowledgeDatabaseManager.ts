import type BetterSqlite3 from 'better-sqlite3';
import { DocType, type CompanyDossier, type KnowledgeDocumentRow } from './types';

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class KnowledgeDatabaseManager {
  public readonly db: BetterSqlite3.Database;

  constructor(sqliteDb: BetterSqlite3.Database) {
    this.db = sqliteDb;
    this.ensureSchema();
  }

  public ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS knowledge_documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        source_uri TEXT NOT NULL DEFAULT '',
        raw_text TEXT NOT NULL DEFAULT '',
        structured_data TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS resume_nodes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        document_id INTEGER,
        node_type TEXT NOT NULL DEFAULT 'chunk',
        title TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        keywords TEXT NOT NULL DEFAULT '[]',
        embedding TEXT,
        embedding_space TEXT,
        metadata TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS company_dossiers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_key TEXT NOT NULL UNIQUE,
        company_name TEXT NOT NULL,
        dossier_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS user_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        profile_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS role_insight_analyses (
        id TEXT PRIMARY KEY,
        jd_title TEXT NOT NULL DEFAULT '',
        jd_company TEXT NOT NULL DEFAULT '',
        overall_score REAL NOT NULL DEFAULT 0,
        report_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  }

  public saveDocument(
    type: DocType | string,
    sourceUri: string,
    rawText: string,
    structuredData: Record<string, unknown> | null,
  ): KnowledgeDocumentRow {
    const now = new Date().toISOString();
    const del = this.db.prepare('DELETE FROM knowledge_documents WHERE type = ?');
    const delNodes = this.db.prepare(
      'DELETE FROM resume_nodes WHERE document_id IN (SELECT id FROM knowledge_documents WHERE type = ?)',
    );
    delNodes.run(type);
    del.run(type);

    const ins = this.db.prepare(
      `INSERT INTO knowledge_documents (type, source_uri, raw_text, structured_data, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const info = ins.run(
      type,
      sourceUri,
      rawText,
      structuredData ? JSON.stringify(structuredData) : null,
      now,
      now,
    );
    return {
      id: Number(info.lastInsertRowid),
      type,
      source_uri: sourceUri,
      raw_text: rawText,
      structured_data: structuredData,
      created_at: now,
      updated_at: now,
    };
  }

  public getLatestDocument(type: DocType | string): KnowledgeDocumentRow | null {
    const row = this.db
      .prepare(
        `SELECT id, type, source_uri, raw_text, structured_data, created_at, updated_at
         FROM knowledge_documents
         WHERE type = ?
         ORDER BY updated_at DESC, id DESC
         LIMIT 1`,
      )
      .get(type) as
      | {
          id: number;
          type: string;
          source_uri: string;
          raw_text: string;
          structured_data: string | null;
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      ...row,
      structured_data: safeJsonParse<Record<string, unknown> | null>(row.structured_data, null),
    };
  }

  public deleteDocumentsByType(type: DocType | string): void {
    this.db
      .prepare(
        'DELETE FROM resume_nodes WHERE document_id IN (SELECT id FROM knowledge_documents WHERE type = ?)',
      )
      .run(type);
    this.db.prepare('DELETE FROM knowledge_documents WHERE type = ?').run(type);
  }

  public replaceNodes(
    documentId: number,
    nodes: Array<{
      node_type: string;
      title: string;
      content: string;
      keywords: string[];
      embedding?: number[] | null;
      embedding_space?: string | null;
      metadata?: Record<string, unknown> | null;
    }>,
  ): void {
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM resume_nodes WHERE document_id = ?').run(documentId);
      const stmt = this.db.prepare(
        `INSERT INTO resume_nodes (document_id, node_type, title, content, keywords, embedding, embedding_space, metadata, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const now = new Date().toISOString();
      for (const n of nodes) {
        stmt.run(
          documentId,
          n.node_type,
          n.title,
          n.content,
          JSON.stringify(n.keywords ?? []),
          n.embedding ? JSON.stringify(n.embedding) : null,
          n.embedding_space ?? null,
          n.metadata ? JSON.stringify(n.metadata) : null,
          now,
        );
      }
    });
    tx();
  }

  public getAllNodes(): Array<{
    id: number;
    document_id: number;
    node_type: string;
    title: string;
    content: string;
    keywords: string[];
    embedding?: number[];
    embedding_space?: string;
  }> {
    const rows = this.db
      .prepare(
        `SELECT id, document_id, node_type, title, content, keywords, embedding, embedding_space
         FROM resume_nodes
         ORDER BY id ASC`,
      )
      .all() as Array<{
      id: number;
      document_id: number;
      node_type: string;
      title: string;
      content: string;
      keywords: string;
      embedding: string | null;
      embedding_space: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      document_id: r.document_id,
      node_type: r.node_type,
      title: r.title,
      content: r.content,
      keywords: safeJsonParse<string[]>(r.keywords, []),
      embedding: r.embedding ? safeJsonParse<number[] | undefined>(r.embedding, undefined) : undefined,
      embedding_space: r.embedding_space ?? undefined,
    }));
  }

  public getCompanyDossier(company: string): CompanyDossier | null {
    const key = company.trim().toLowerCase();
    if (!key) return null;
    const row = this.db
      .prepare('SELECT dossier_json FROM company_dossiers WHERE company_key = ?')
      .get(key) as { dossier_json: string } | undefined;
    if (!row) return null;
    const parsed = safeJsonParse<CompanyDossier | null>(row.dossier_json, null);
    return parsed ? { ...parsed, cached: true } : null;
  }

  public saveCompanyDossier(dossier: CompanyDossier): void {
    const key = (dossier.normalizedCompany || dossier.company).trim().toLowerCase();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO company_dossiers (company_key, company_name, dossier_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(company_key) DO UPDATE SET
           company_name = excluded.company_name,
           dossier_json = excluded.dossier_json,
           updated_at = excluded.updated_at`,
      )
      .run(key, dossier.company, JSON.stringify({ ...dossier, updatedAt: now }), now, now);
  }

  public getUserProfileExtras(): Record<string, unknown> {
    const row = this.db
      .prepare('SELECT profile_json FROM user_profile WHERE id = 1')
      .get() as { profile_json: string } | undefined;
    return safeJsonParse<Record<string, unknown>>(row?.profile_json, {});
  }

  public setUserProfileExtras(patch: Record<string, unknown>): Record<string, unknown> {
    const next = { ...this.getUserProfileExtras(), ...patch };
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO user_profile (id, profile_json, updated_at)
         VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at`,
      )
      .run(JSON.stringify(next), now);
    return next;
  }

  public saveRoleInsightReport(report: {
    id: string;
    jdTitle?: string;
    jdCompany?: string;
    overallScore?: number;
    createdAt?: string;
    updatedAt?: string;
    [k: string]: unknown;
  }): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO role_insight_analyses (id, jd_title, jd_company, overall_score, report_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           jd_title = excluded.jd_title,
           jd_company = excluded.jd_company,
           overall_score = excluded.overall_score,
           report_json = excluded.report_json,
           updated_at = excluded.updated_at`,
      )
      .run(
        report.id,
        String(report.jdTitle ?? ''),
        String(report.jdCompany ?? ''),
        Number(report.overallScore ?? 0),
        JSON.stringify({ ...report, updatedAt: now }),
        report.createdAt ?? now,
        now,
      );
  }

  public getRoleInsightReport<T = Record<string, unknown>>(analysisId?: string): T | null {
    const row = analysisId
      ? (this.db
          .prepare('SELECT report_json FROM role_insight_analyses WHERE id = ?')
          .get(analysisId) as { report_json: string } | undefined)
      : (this.db
          .prepare('SELECT report_json FROM role_insight_analyses ORDER BY updated_at DESC LIMIT 1')
          .get() as { report_json: string } | undefined);
    return safeJsonParse<T | null>(row?.report_json, null);
  }

  public listRoleInsightHistory(limit = 20): Array<{
    id: string;
    jdTitle: string;
    jdCompany: string;
    overallScore: number;
    createdAt: string;
    updatedAt: string;
  }> {
    const rows = this.db
      .prepare(
        `SELECT id, jd_title, jd_company, overall_score, created_at, updated_at
         FROM role_insight_analyses
         ORDER BY updated_at DESC
         LIMIT ?`,
      )
      .all(Math.max(1, Math.min(100, limit))) as Array<{
      id: string;
      jd_title: string;
      jd_company: string;
      overall_score: number;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      jdTitle: r.jd_title,
      jdCompany: r.jd_company,
      overallScore: r.overall_score,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
}

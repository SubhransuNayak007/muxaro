'use client';

import {
  formatSkillDisplay,
  generateTailoredSummary,
  normalizeProseAcronyms,
  rewriteBulletWithXyzCoach,
  stripUnresolvedPlaceholders,
} from './tailor.ts';
import type { MuxaroResume } from './types.ts';
import {
  loadAiV3Settings,
  loadClientByokKey,
  resolveAiHttpOrigin,
} from '../ai/v3/settings-store.ts';

export interface ResumeAiResult {
  text: string;
  source: 'llm' | 'local-nlp';
  engineLabel: string;
}

async function tryCompleteWithConnectedAi(opts: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<{ text: string; engineLabel: string } | null> {
  if (typeof window === 'undefined') return null;

  try {
    const settings = loadAiV3Settings();
    if (settings.runtimePreference === 'tier0-offline') return null;

    const byok = await loadClientByokKey().catch(() => null);
    if (!byok?.apiKey && !settings.allowPublicTrialFallback) {
      // Avoid 401 noise in console when user has not enabled trial or BYOK
      return null;
    }

    const origin = resolveAiHttpOrigin();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 14_000);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (byok?.apiKey) headers['x-muxaro-byok'] = byok.apiKey;

      const res = await fetch(`${origin}/api/v1/ai/chat`, {
        method: 'POST',
        headers,
        signal: ctrl.signal,
        body: JSON.stringify({
          provider: byok?.provider || settings.provider || 'gemini',
          model: settings.model || undefined,
          systemPrompt: opts.systemPrompt,
          messages: [{ role: 'user', content: opts.userPrompt }],
          temperature: opts.temperature ?? 0.25,
          maxTokens: opts.maxTokens ?? 420,
        }),
      });

      if (!res.ok || !res.body) return null;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let assembled = '';
      let engineLabel = byok?.provider ? `${byok.provider.toUpperCase()} AI` : 'Muxaro AI';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const frames = buf.split('\n\n');
        buf = frames.pop() || '';
        for (const frame of frames) {
          const line = frame.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const payloadRaw = line.slice(5).trim();
          if (!payloadRaw) continue;
          try {
            const chunk = JSON.parse(payloadRaw) as {
              token?: string;
              error?: string;
              engineLabel?: string;
            };
            if (chunk.error) return null;
            if (chunk.engineLabel) engineLabel = chunk.engineLabel;
            if (chunk.token) assembled += chunk.token;
          } catch {
            // ignore partial JSON frames
          }
        }
      }

      const cleaned = normalizeProseAcronyms(
        stripUnresolvedPlaceholders(
          assembled
            .replace(/^["'`*\-\u2022]+\s*/, '')
            .replace(/["'`]+$/, '')
            .trim()
        )
      );
      if (cleaned.length < 18) return null;
      return { text: cleaned, engineLabel };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function aiPolishBullet(params: {
  bullet: string;
  roleTitle?: string;
  company?: string;
  targetTitle?: string;
  missingKeyword?: string;
}): Promise<ResumeAiResult> {
  const localText = rewriteBulletWithXyzCoach(params.bullet, params.missingKeyword);
  const kwHint = params.missingKeyword ? formatSkillDisplay(params.missingKeyword) : '';

  const llm = await tryCompleteWithConnectedAi({
    systemPrompt:
      'You are an executive technical resume editor. Rewrite the single resume bullet to open with a strong past-tense action verb, use active voice, fix acronym casing (API, SQL, CI/CD, A/B Testing), and remove fluff. STRICT RULES: NEVER invent numbers, percentages, dollar figures, or bracket placeholders like [X%] or [90%]. Output ONLY the rewritten single sentence with no bullet marker or quotes.',
    userPrompt: [
      `Target Role: ${params.targetTitle || params.roleTitle || 'Software Engineer'}`,
      params.company ? `Context: ${params.roleTitle || ''} at ${params.company}` : '',
      kwHint ? `Naturally weave in if factually relevant: ${kwHint}` : '',
      `Original Bullet: ${params.bullet}`,
    ]
      .filter(Boolean)
      .join('\n'),
    maxTokens: 160,
  });

  if (llm) {
    return {
      text: llm.text,
      source: 'llm',
      engineLabel: llm.engineLabel,
    };
  }

  return {
    text: localText,
    source: 'local-nlp',
    engineLabel: 'Local XYZ Engine',
  };
}

export async function aiTailorSummary(params: {
  resume: MuxaroResume;
  targetTitle: string;
  matchedKeywords: string[];
  missingKeywords?: string[];
  jobDescription?: string;
}): Promise<ResumeAiResult> {
  const localSummary = generateTailoredSummary(
    params.resume,
    params.targetTitle,
    params.matchedKeywords
  );

  const expSnapshot = params.resume.experience
    .filter((e) => !e.disabled)
    .slice(0, 3)
    .map((e) => `${e.role} @ ${e.company}: ${e.bullets.slice(0, 2).join('; ')}`)
    .join('\n');

  const projSnapshot = params.resume.projects
    .filter((p) => !p.disabled)
    .slice(0, 3)
    .map((p) => `${p.name}: ${p.bullets.slice(0, 2).join('; ')}`)
    .join('\n');

  const topSkills = params.resume.skills
    .flatMap((s) => s.items)
    .slice(0, 12)
    .map(formatSkillDisplay)
    .join(', ');

  const llm = await tryCompleteWithConnectedAi({
    systemPrompt:
      'You are an executive resume strategist. Write a crisp, 2-sentence ATS-ready executive summary tailored to the target role. STRICT RULES: Base every claim strictly on the candidate facts provided. Never invent metrics, employers, or years. Never output placeholders like [X%], clichés like "proven track record" or "brings hands-on experience", or lowercase acronyms. Output ONLY the 2 sentences.',
    userPrompt: [
      `Target Role: ${params.targetTitle || params.resume.profile.headline}`,
      `Verified Skills: ${topSkills}`,
      `Verified Matched JD Terms: ${params.matchedKeywords.slice(0, 8).map(formatSkillDisplay).join(', ')}`,
      expSnapshot ? `Experience:\n${expSnapshot}` : '',
      projSnapshot ? `Projects:\n${projSnapshot}` : '',
      params.jobDescription ? `JD Excerpt:\n${params.jobDescription.slice(0, 700)}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    maxTokens: 220,
  });

  if (llm) {
    return {
      text: llm.text,
      source: 'llm',
      engineLabel: llm.engineLabel,
    };
  }

  return {
    text: localSummary,
    source: 'local-nlp',
    engineLabel: 'Local Synthesis Engine',
  };
}

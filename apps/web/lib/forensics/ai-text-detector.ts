/**
 * Honest Browser-Local AI Text Detector Engine
 *
 * Strictly separates:
 * 1. Objective Stylometric Telemetry (computed locally with zero hardcoded AI phrase lists
 *    and zero fabricated AI percentage heuristics).
 * 2. Real ONNX Neural Classifier Inference via `@huggingface/transformers`
 *    (`onnx-community/chatgpt-detector-roberta-ONNX` & `onnx-community/roberta-base-openai-detector-ONNX`),
 *    running in WebGPU / WASM inside browser memory with sentence-level + passage logits.
 */

export type NeuralTextModelId =
  | 'onnx-community/chatgpt-detector-roberta-ONNX'
  | 'onnx-community/roberta-base-openai-detector-ONNX';

export interface NeuralTextModelInfo {
  id: NeuralTextModelId;
  name: string;
  trainedOn: string;
  caveat: string;
}

export const NEURAL_TEXT_MODELS: ReadonlyArray<NeuralTextModelInfo> = [
  {
    id: 'onnx-community/chatgpt-detector-roberta-ONNX',
    name: 'ChatGPT Detector RoBERTa (HC3)',
    trainedOn: 'Fine-tuned on Hello-SimpleAI HC3 Human vs ChatGPT corpus',
    caveat: 'Best calibrated on prose 40+ words; accuracy drops on very short snippets or newer/edited styles.',
  },
  {
    id: 'onnx-community/roberta-base-openai-detector-ONNX',
    name: 'OpenAI RoBERTa Base Detector',
    trainedOn: 'OpenAI GPT-2 output vs WebText detection checkpoint',
    caveat: 'Classic baseline detector; can under-score newer RLHF models or flag rigid formal prose.',
  },
];

export interface StylometricTelemetry {
  wordCount: number;
  charCount: number;
  sentenceCount: number;
  readTimeMinutes: number;
  meanSentenceWords: number;
  sentenceLengthStdDev: number;
  /** Coefficient of variation (stdDev / mean) expressed 0..100+ — descriptive only, not an AI verdict. */
  burstinessCVPct: number;
  /** Sliding-window 40-word Type-Token Ratio % */
  lexicalDiversityPct: number;
  bigramRepeatPct: number;
  avgWordLength: number;
}

export interface NeuralSentenceResult {
  index: number;
  text: string;
  wordCount: number;
  aiProbability: number | null; // 0..100 strictly from ONNX logits
  humanProbability: number | null; // 0..100 strictly from ONNX logits
  rawLabel: string | null;
}

export interface NeuralTextInferenceResult {
  modelId: NeuralTextModelId;
  device: 'webgpu' | 'wasm';
  aiProbability: number; // 0..100 from transformer softmax
  humanProbability: number; // 0..100 from transformer softmax
  verdict: 'AI-Leaning (Neural)' | 'Mixed / Uncertain (Neural)' | 'Human-Leaning (Neural)';
  sentences: NeuralSentenceResult[];
  chunksEvaluated: number;
  elapsedMs: number;
}

export const AI_DETECTOR_TEXT_SAMPLES: ReadonlyArray<{
  id: string;
  label: string;
  text: string;
}> = [
  {
    id: 'notes',
    label: 'Casual Developer Note',
    text: `I spent three hours debugging a CSS stacking bug tonight, and the culprit wasn't even CSS—it was a portal mount inside a backdrop-filtered wrapper. Why do browsers still surprise us like that? Once we lifted the z-index on the outer section and removed the full-screen blur scrim, everything snapped open in under a frame. Still need to double-check Safari on mobile tomorrow morning before tagging a release.`,
  },
  {
    id: 'formal',
    label: 'Formal Essay Passage',
    text: `Distributed systems routinely trade strict linearizability for lower tail latency and partition availability across geographically replicated clusters. In practice, read-heavy workloads benefit substantially from bounded staleness replicas combined with idempotent retry tokens at the edge gateway. Operators must still audit clock-skew bounds carefully before trusting timestamp ordering for financial ledger reconciliation.`,
  },
];

export function splitIntoSentences(text: string): string[] {
  const normalized = text
    .replace(/\r\n/g, '\n')
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|etc|e\.g|i\.e|U\.S|U\.K)\./gi, '$1\u0001')
    .replace(/(\d)\.(\d)/g, '$1\u0002$2');

  return normalized
    .split(/(?<=[.!?])\s+|\n{2,}/)
    .map((s) => s.replace(/\u0001/g, '.').replace(/\u0002/g, '.').trim())
    .filter((s) => s.length > 0);
}

function tokenizeWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(Boolean);
}

/**
 * Pure descriptive stylometry: reports only objective measurements without invented verdicts.
 */
export function computeStylometricTelemetry(rawText: string): {
  telemetry: StylometricTelemetry;
  sentences: string[];
} {
  const trimmed = rawText.trim();
  const charCount = trimmed.length;
  const words = tokenizeWords(trimmed);
  const wordCount = words.length;
  const sentences = trimmed ? splitIntoSentences(trimmed) : [];
  const sentenceCount = sentences.length;
  const readTimeMinutes = Math.max(1, Math.round(wordCount / 220));

  if (wordCount === 0 || sentenceCount === 0) {
    return {
      sentences,
      telemetry: {
        wordCount,
        charCount,
        sentenceCount,
        readTimeMinutes: 0,
        meanSentenceWords: 0,
        sentenceLengthStdDev: 0,
        burstinessCVPct: 0,
        lexicalDiversityPct: 0,
        bigramRepeatPct: 0,
        avgWordLength: 0,
      },
    };
  }

  const sentLengths = sentences.map((s) => Math.max(1, tokenizeWords(s).length));
  const meanSentenceWords = sentLengths.reduce((a, b) => a + b, 0) / sentLengths.length;
  const variance =
    sentLengths.reduce((acc, l) => acc + (l - meanSentenceWords) ** 2, 0) / sentLengths.length;
  const sentenceLengthStdDev = Math.sqrt(variance);
  const burstinessCVPct = meanSentenceWords > 0 ? Math.round((sentenceLengthStdDev / meanSentenceWords) * 100) : 0;

  // Sliding-window Type-Token Ratio (normalized to 40-word chunks so document length doesn't skew)
  const win = Math.min(40, words.length);
  let ttrSum = 0;
  let winCount = 0;
  for (let i = 0; i <= words.length - win; i += Math.max(1, Math.floor(win / 2))) {
    const slice = words.slice(i, i + win);
    ttrSum += new Set(slice).size / slice.length;
    winCount += 1;
  }
  const lexicalDiversityPct = Math.round((ttrSum / Math.max(1, winCount)) * 100);

  const bigrams = new Map<string, number>();
  let totalBigrams = 0;
  for (let i = 0; i < words.length - 1; i += 1) {
    const bg = `${words[i]} ${words[i + 1]}`;
    bigrams.set(bg, (bigrams.get(bg) ?? 0) + 1);
    totalBigrams += 1;
  }
  let repeated = 0;
  for (const c of bigrams.values()) {
    if (c >= 2) repeated += c - 1;
  }
  const bigramRepeatPct = totalBigrams > 0 ? Math.round((repeated / totalBigrams) * 1000) / 10 : 0;

  let charSum = 0;
  for (const w of words) charSum += w.length;
  const avgWordLength = Math.round((charSum / words.length) * 100) / 100;

  return {
    sentences,
    telemetry: {
      wordCount,
      charCount,
      sentenceCount,
      readTimeMinutes,
      meanSentenceWords: Math.round(meanSentenceWords * 10) / 10,
      sentenceLengthStdDev: Math.round(sentenceLengthStdDev * 10) / 10,
      burstinessCVPct,
      lexicalDiversityPct,
      bigramRepeatPct,
      avgWordLength,
    },
  };
}

export function parseTextClassifierOutput(
  output: Array<{ label: string; score: number }> | { label: string; score: number }
): { aiProbability: number; humanProbability: number; topLabel: string } {
  const arr = Array.isArray(output) ? output : [output];
  let aiScore = 0;
  let humanScore = 0;
  let hasAi = false;
  let hasHuman = false;
  let topLabel = arr[0]?.label ?? '';

  for (const item of arr) {
    const lbl = (item.label || '').trim().toLowerCase();
    const s = Math.max(0, Math.min(1, Number(item.score) || 0));
    if (lbl === 'chatgpt' || lbl === 'fake' || lbl === 'ai' || lbl === 'label_1' || lbl === 'generated') {
      aiScore = s;
      hasAi = true;
    } else if (lbl === 'human' || lbl === 'real' || lbl === 'label_0') {
      humanScore = s;
      hasHuman = true;
    }
  }

  if (hasAi && !hasHuman) humanScore = 1 - aiScore;
  else if (hasHuman && !hasAi) aiScore = 1 - humanScore;
  else if (!hasAi && !hasHuman && arr[0]) {
    aiScore = 0.5;
    humanScore = 0.5;
  }

  const sum = aiScore + humanScore;
  const aiPct = sum > 0 ? Math.round((aiScore / sum) * 100) : 50;
  return {
    aiProbability: Math.max(0, Math.min(100, aiPct)),
    humanProbability: Math.max(0, Math.min(100, 100 - aiPct)),
    topLabel,
  };
}

type TextClassifierPipe = (
  input: string,
  opts?: { top_k?: number | null }
) => Promise<Array<{ label: string; score: number }>>;

const classifierCache = new Map<NeuralTextModelId, Promise<{ pipe: TextClassifierPipe; device: 'webgpu' | 'wasm' }>>();

export async function runNeuralTextDetection(
  rawText: string,
  options: {
    modelId?: NeuralTextModelId;
    onProgress?: (info: { status: string; progress?: number; file?: string }) => void;
  } = {}
): Promise<NeuralTextInferenceResult> {
  if (typeof window === 'undefined') {
    throw new Error('Neural text detection must run in the browser.');
  }

  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('Enter text before running the neural detector.');

  const modelId: NeuralTextModelId =
    options.modelId ?? 'onnx-community/chatgpt-detector-roberta-ONNX';

  let loader = classifierCache.get(modelId);
  if (!loader) {
    loader = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
      const device: 'webgpu' | 'wasm' = hasWebGpu ? 'webgpu' : 'wasm';

      const pipe = await (pipeline as unknown as (
        task: string,
        model: string,
        opts: Record<string, unknown>
      ) => Promise<TextClassifierPipe>)('text-classification', modelId, {
        device,
        dtype: 'q8',
        progress_callback: options.onProgress,
      });
      return { pipe, device };
    })().catch((err) => {
      classifierCache.delete(modelId);
      throw err;
    });
    classifierCache.set(modelId, loader);
  }

  const { pipe, device } = await loader;
  const t0 = performance.now();

  // Split long documents into ~1,400-char overlapping chunks to respect RoBERTa's 512-token ceiling cleanly
  const chunks: string[] = [];
  if (trimmed.length <= 1400) {
    chunks.push(trimmed);
  } else {
    for (let pos = 0; pos < trimmed.length; pos += 1200) {
      chunks.push(trimmed.slice(pos, pos + 1400));
      if (chunks.length >= 8) break;
    }
  }

  let docAiSum = 0;
  for (const ch of chunks) {
    const raw = await pipe(ch, { top_k: 2 });
    const parsed = parseTextClassifierOutput(raw);
    docAiSum += parsed.aiProbability;
  }
  const aiProbability = Math.round(docAiSum / Math.max(1, chunks.length));
  const humanProbability = 100 - aiProbability;

  const rawSentences = splitIntoSentences(trimmed).slice(0, 45);
  const sentences: NeuralSentenceResult[] = [];
  for (let i = 0; i < rawSentences.length; i += 1) {
    const sText = rawSentences[i];
    const wc = tokenizeWords(sText).length;
    if (wc < 4) {
      sentences.push({
        index: i,
        text: sText,
        wordCount: wc,
        aiProbability: null,
        humanProbability: null,
        rawLabel: null,
      });
      continue;
    }
    const raw = await pipe(sText, { top_k: 2 });
    const parsed = parseTextClassifierOutput(raw);
    sentences.push({
      index: i,
      text: sText,
      wordCount: wc,
      aiProbability: parsed.aiProbability,
      humanProbability: parsed.humanProbability,
      rawLabel: parsed.topLabel,
    });
  }

  const verdict: NeuralTextInferenceResult['verdict'] =
    aiProbability >= 65
      ? 'AI-Leaning (Neural)'
      : aiProbability >= 38
        ? 'Mixed / Uncertain (Neural)'
        : 'Human-Leaning (Neural)';

  return {
    modelId,
    device,
    aiProbability,
    humanProbability,
    verdict,
    sentences,
    chunksEvaluated: chunks.length,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

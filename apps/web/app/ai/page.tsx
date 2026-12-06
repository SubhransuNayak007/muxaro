import React from 'react';
import type { Metadata } from 'next';
import WebAiWorkspace from '@/components/ai/WebAiWorkspace';
import { constructMetadata } from '@/lib/seo';

export const metadata: Metadata = constructMetadata({
  title: 'MUXARO Copilot — Offline Multi-Phase, API & Local Model Workspace',
  description:
    'Convert PDF to Excel, generate workbooks offline, run multi-phase workflows, execute Pyodide Python, use Ollama/LM Studio, or connect Gemini, OpenAI, and Claude.',
  path: '/ai',
});

export default function CopilotPage() {
  return <WebAiWorkspace />;
}

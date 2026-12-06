'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  CheckCircle2,
  Download,
  GitBranch,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
  FolderOpen,
} from 'lucide-react';
import {
  BUILTIN_WORKFLOW_TEMPLATES,
  validateWorkflowChain,
  WORKFLOW_NODE_CATALOG,
  type WorkflowMediaType,
  type WorkflowTemplate,
} from '@/lib/processing/workflow-engine';
import {
  executeWorkflowPipeline,
  type WorkflowExecutionLog,
} from '@/lib/processing/workflow-runner';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import { registerWorkspaceAsset } from '@/lib/workspace/project-store';
import { formatBytes } from '@/lib/formatters';

const CUSTOM_WF_STORAGE_KEY = 'muxaro_custom_workflows_v1';

export default function WorkflowBuilderWorkspace() {
  const [inputType, setInputType] = useState<WorkflowMediaType>('image');
  const [stepNodeIds, setStepNodeIds] = useState<string[]>([
    'img_resize_1600',
    'img_strip_exif_webp',
    'bundle_zip',
  ]);
  const [customTemplates, setCustomTemplates] = useState<WorkflowTemplate[]>([]);
  const [workflowName, setWorkflowName] = useState('Custom Processing Pipeline');

  const [files, setFiles] = useState<File[]>([]);
  const [running, setRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<WorkflowExecutionLog[]>([]);
  const [outputs, setOutputs] = useState<Array<{ file: File; url: string }>>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_WF_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WorkflowTemplate[];
        if (Array.isArray(parsed)) setCustomTemplates(parsed);
      }
    } catch {}
  }, []);

  const validation = useMemo(
    () => validateWorkflowChain(inputType, stepNodeIds),
    [inputType, stepNodeIds]
  );

  const nodeMap = useMemo(
    () => new Map(WORKFLOW_NODE_CATALOG.map((n) => [n.id, n])),
    []
  );

  const handleLoadTemplate = (tpl: WorkflowTemplate) => {
    setWorkflowName(tpl.name);
    setInputType(tpl.inputType);
    setStepNodeIds([...tpl.stepNodeIds]);
    setOutputs([]);
    setLogs([]);
    setErrorMsg(null);
  };

  const handleSaveCustomTemplate = () => {
    if (!validation.valid) return;
    const next: WorkflowTemplate = {
      id: `custom-${Date.now()}`,
      name: workflowName.trim() || 'Saved Workflow',
      description: `${inputType.toUpperCase()} -> ${stepNodeIds.length} step(s) -> ${(validation.expectedOutputType || '').toUpperCase()}`,
      inputType,
      stepNodeIds: [...stepNodeIds],
    };
    const updated = [next, ...customTemplates].slice(0, 12);
    setCustomTemplates(updated);
    try {
      localStorage.setItem(CUSTOM_WF_STORAGE_KEY, JSON.stringify(updated));
    } catch {}
  };

  const handleExecuteWorkflow = async () => {
    if (!validation.valid || files.length === 0 || running) return;
    setRunning(true);
    setErrorMsg(null);
    setOutputs([]);
    setLogs([]);
    try {
      const res = await executeWorkflowPipeline(files, stepNodeIds, (_idx, msg) =>
        setStatusMessage(msg)
      );
      setLogs(res.logs);
      const created = res.outputFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      }));
      setOutputs(created);

      for (const out of res.outputFiles) {
        const domain =
          validation.expectedOutputType === 'pdf'
            ? 'pdf'
            : validation.expectedOutputType === 'audio'
            ? 'audio'
            : validation.expectedOutputType === 'video'
            ? 'video'
            : validation.expectedOutputType === 'image'
            ? 'image'
            : 'utility';
        await saveWorkspaceOutput({
          fileName: out.name,
          toolName: workflowName || 'Workflow Pipeline',
          toolHref: '/tools/workflows',
          domain,
          mimeType: out.type,
          sizeBytes: out.size,
          blob: out,
        }).catch(() => {});
        await registerWorkspaceAsset({
          file: out,
          fileName: out.name,
          mimeType: out.type,
          domain,
          toolHref: '/tools/workflows',
        }).catch(() => {});
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Workflow execution failed.');
    } finally {
      setRunning(false);
      setStatusMessage('');
    }
  };

  const acceptByInput: Record<WorkflowMediaType, string> = {
    pdf: '.pdf,application/pdf',
    image: 'image/*',
    audio: 'audio/*',
    video: 'video/*',
    markdown: '.md,.txt',
    xlsx: '.xlsx',
    zip: '.zip',
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Tools</span>
        </Link>
        <Link
          href="/tools/batch-centre"
          className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs font-semibold hover:border-line-hover"
        >
          Open Batch Queue
        </Link>
      </div>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs font-medium text-content-secondary">
          <GitBranch className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          <span>Typed DAG Validation and Zero-Reupload Chaining</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-content tracking-tight">
          Multi-Tool Visual Workflow Builder
        </h1>
        <p className="text-sm text-content-secondary max-w-3xl">
          Chain multiple real MUXARO engines into repeatable pipelines with live type-compatibility checks between steps, reusable presets, and direct workspace export.
        </p>
      </header>

      {/* Preset Templates */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-content">Ready-to-Run Workflow Templates</div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {[...BUILTIN_WORKFLOW_TEMPLATES, ...customTemplates].map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleLoadTemplate(tpl)}
              className="p-4 rounded-2xl border border-line bg-surface hover:border-brand text-left space-y-1.5 transition-colors"
            >
              <div className="text-xs font-semibold text-content">{tpl.name}</div>
              <div className="text-[11px] text-content-secondary line-clamp-2">{tpl.description}</div>
              <div className="text-[10px] font-mono text-brand pt-1">
                {tpl.inputType.toUpperCase()} ({tpl.stepNodeIds.length} steps)
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Pipeline DAG Designer */}
        <div className="lg:col-span-7 p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold text-content"
            />
            <select
              value={inputType}
              onChange={(e) => setInputType(e.target.value as WorkflowMediaType)}
              className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold"
            >
              <option value="image">Input: Image(s)</option>
              <option value="pdf">Input: PDF(s)</option>
              <option value="audio">Input: Audio</option>
              <option value="video">Input: Video</option>
            </select>
          </div>

          <div className="space-y-2">
            {stepNodeIds.map((id, idx) => {
              const spec = nodeMap.get(id);
              return (
                <div key={`${id}-${idx}`} className="space-y-1">
                  <div className="p-3 rounded-xl border border-line bg-surface-elevated flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface border border-line">
                          Step {idx + 1}
                        </span>
                        <span className="font-semibold text-content">
                          {spec?.title || id}
                        </span>
                      </div>
                      {spec && (
                        <div className="text-[11px] text-content-secondary">
                          Expects [{spec.inputTypes.join(' | ')}] → Outputs [{spec.outputType}]
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setStepNodeIds((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-content-secondary hover:text-error"
                      aria-label={`Remove step ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {idx < stepNodeIds.length - 1 && (
                    <div className="flex justify-center text-content-secondary">
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add compatible step */}
          <div className="pt-2 border-t border-line flex flex-wrap items-center gap-2">
            <select
              onChange={(e) => {
                if (e.target.value) {
                  setStepNodeIds((prev) => [...prev, e.target.value]);
                  e.target.value = '';
                }
              }}
              defaultValue=""
              className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface-elevated font-medium"
            >
              <option value="" disabled>
                + Append Processing Node…
              </option>
              {WORKFLOW_NODE_CATALOG.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.title} ({node.inputTypes.join('/')} → {node.outputType})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!validation.valid}
              onClick={handleSaveCustomTemplate}
              className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Template</span>
            </button>
          </div>

          {/* Live Compatibility Check */}
          {validation.valid ? (
            <div className="p-3 rounded-xl border border-success/30 bg-success-bg text-success flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Pipeline valid: {inputType.toUpperCase()} → {stepNodeIds.length} node(s) →{' '}
                {(validation.expectedOutputType || '').toUpperCase()}
              </span>
            </div>
          ) : (
            <div className="p-3 rounded-xl border border-warning/30 bg-warning-bg text-warning space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Incompatible Workflow Wiring</span>
              </div>
              {validation.errors.map((e, i) => (
                <div key={i}>{e}</div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Execute Pipeline */}
        <div className="lg:col-span-5 p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
          <div className="font-bold text-sm text-content">Run Workflow Locally</div>

          <label className="p-5 rounded-2xl border-2 border-dashed border-line bg-surface-elevated/50 hover:border-line-hover cursor-pointer flex items-center gap-3">
            <FolderOpen className="w-6 h-6 text-brand shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-semibold text-content">
                {files.length > 0
                  ? `${files.length} input file(s) staged`
                  : `Upload ${inputType.toUpperCase()} file(s)`}
              </div>
              <div className="text-[11px] text-content-secondary">
                {files.map((f) => f.name).join(', ') || 'Processed sequentially through every pipeline node'}
              </div>
            </div>
            <input
              type="file"
              multiple
              accept={acceptByInput[inputType]}
              className="sr-only"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
            />
          </label>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl border border-error/30 bg-error-bg text-error font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={!validation.valid || files.length === 0 || running}
            onClick={() => void handleExecuteWorkflow()}
            className="w-full py-2.5 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{statusMessage || 'Executing Pipeline…'}</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Execute {stepNodeIds.length}-Step Workflow</span>
              </>
            )}
          </button>

          {logs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-line font-mono text-[11px]">
              {logs.map((l) => (
                <div key={l.stepNumber} className="flex items-center justify-between text-content-secondary">
                  <span>
                    #{l.stepNumber} {l.nodeId}
                  </span>
                  <span>
                    {formatBytes(l.sizeBytes)} in {l.elapsedMs}ms
                  </span>
                </div>
              ))}
            </div>
          )}

          {outputs.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-line">
              <div className="font-bold text-content">Workflow Outputs Saved to Workspace</div>
              {outputs.map((out, i) => (
                <a
                  key={i}
                  href={out.url}
                  download={out.file.name}
                  className="p-2.5 rounded-xl border border-success/30 bg-success-bg text-success font-semibold flex items-center justify-between gap-2"
                >
                  <span className="truncate">{out.file.name}</span>
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <Download className="w-3.5 h-3.5" />
                    <span>{formatBytes(out.file.size)}</span>
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

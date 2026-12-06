'use client';

import React, { useEffect, useState } from 'react';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import PdfHubView from './PdfHubView';
import PdfReaderStage from './PdfReaderStage';

export interface PdfWorkspaceShellProps {
  initialView?: 'hub' | 'reader';
  onScanCamera?: () => void;
  onOpenDrive?: () => void;
  onOpenAiWithFile?: (file?: File) => void;
}

/**
 * Unified Adobe + PDFgear Document Workspace controller:
 * seamlessly bridges Recent Document Hub and 95%-viewport Reader + In-Place Tool Sheet.
 */
export default function PdfWorkspaceShell({
  initialView = 'hub',
  onScanCamera,
  onOpenDrive,
  onOpenAiWithFile,
}: PdfWorkspaceShellProps) {
  const { artifact, setArtifactFromFile } = useOpenedArtifact();
  const [activeFile, setActiveFile] = useState<File | null>(() =>
    initialView === 'reader' && artifact?.domain === 'pdf' ? artifact.file : null
  );

  useEffect(() => {
    if (initialView === 'reader' && artifact?.domain === 'pdf' && !activeFile) {
      setActiveFile(artifact.file);
    }
  }, [initialView, artifact, activeFile]);

  const handleOpenPdf = (file: File) => {
    setActiveFile(file);
    setArtifactFromFile(file, 'pdf', '/tools/pdf/view');
  };

  if (activeFile) {
    return (
      <PdfReaderStage
        file={activeFile}
        onChangeFile={handleOpenPdf}
        onBackToHub={() => setActiveFile(null)}
      />
    );
  }

  return (
    <PdfHubView
      onOpenFile={handleOpenPdf}
      onScanCamera={onScanCamera}
      onOpenDrive={onOpenDrive}
      onOpenAiWithFile={onOpenAiWithFile}
    />
  );
}

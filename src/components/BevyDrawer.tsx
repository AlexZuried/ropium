import React, { useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2, GitBranch, X } from 'lucide-react';

import cargoToml from '../../bevy-rope-hero/Cargo.toml?raw';
import bevyIndexHtml from '../../bevy-rope-hero/index.html?raw';
import bevyReadme from '../../bevy-rope-hero/README.md?raw';
import mainRs from '../../bevy-rope-hero/src/main.rs?raw';
import physicsRs from '../../bevy-rope-hero/src/physics.rs?raw';
import touchRs from '../../bevy-rope-hero/src/touch_controls.rs?raw';
import cityRs from '../../bevy-rope-hero/src/city.rs?raw';
import heroRs from '../../bevy-rope-hero/src/hero.rs?raw';
import ghPagesWorkflow from '../../.github/workflows/deploy-bevy-pages.yml?raw';

interface BevyFile {
  path: string;
  label: string;
  content: string;
}

const BEVY_FILES: BevyFile[] = [
  {
    path: '.github/workflows/deploy-bevy-pages.yml',
    label: 'GitHub Actions CI/CD',
    content: ghPagesWorkflow,
  },
  {
    path: 'bevy-rope-hero/Cargo.toml',
    label: 'Cargo.toml',
    content: cargoToml,
  },
  {
    path: 'bevy-rope-hero/src/main.rs',
    label: 'src/main.rs',
    content: mainRs,
  },
  {
    path: 'bevy-rope-hero/src/physics.rs',
    label: 'src/physics.rs',
    content: physicsRs,
  },
  {
    path: 'bevy-rope-hero/src/touch_controls.rs',
    label: 'src/touch_controls.rs',
    content: touchRs,
  },
  {
    path: 'bevy-rope-hero/src/city.rs',
    label: 'src/city.rs',
    content: cityRs,
  },
  {
    path: 'bevy-rope-hero/src/hero.rs',
    label: 'src/hero.rs',
    content: heroRs,
  },
  {
    path: 'bevy-rope-hero/index.html',
    label: 'index.html',
    content: bevyIndexHtml,
  },
  {
    path: 'bevy-rope-hero/README.md',
    label: 'README.md',
    content: bevyReadme,
  },
];

interface BevyDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const BevyDrawer: React.FC<BevyDrawerProps> = ({ open, onClose }) => {
  const [selectedPath, setSelectedPath] = useState(BEVY_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (!open) return null;

  const activeFile =
    BEVY_FILES.find((f) => f.path === selectedPath) ?? BEVY_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();
      for (const file of BEVY_FILES) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'apex-rope-hero-bevy-gh-pages.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Bevy 0.20 and GitHub Pages Project"
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 text-slate-100">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-white">
              Bevy 0.20 + Avian3D 0.8 &amp; GitHub Pages Pipeline
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Complete Rust/WASM mobile crate and GitHub Actions workflow included in this repository
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloading}
              className="flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>{downloading ? 'Packaging...' : 'Download Project Zip'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Bevy project viewer"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Deployment Guide Strip */}
        <div className="grid grid-cols-1 gap-3 border-b border-white/10 bg-slate-950/60 px-5 py-3 text-xs sm:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <GitBranch className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <div className="font-semibold text-slate-200">01. Push to GitHub</div>
              <div className="text-slate-400">
                Includes <code className="text-slate-300">.github/workflows/deploy-bevy-pages.yml</code>
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
            <div>
              <div className="font-semibold text-slate-200">02. Actions Compiles WASM</div>
              <div className="text-slate-400">
                Runs <code className="text-slate-300">wasm32-unknown-unknown</code>, <code className="text-slate-300">wasm-bindgen</code> &amp; <code className="text-slate-300">wasm-opt</code>
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <div className="font-semibold text-slate-200">03. Test on GitHub Pages</div>
              <div className="text-slate-400">
                Set Repo Settings → Pages → Source: GitHub Actions
              </div>
            </div>
          </div>
        </div>

        {/* File Tabs + Code Viewer */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 bg-slate-950/40 p-2 md:w-64 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
            {BEVY_FILES.map((file) => {
              const active = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex min-h-[40px] items-center rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-800 text-amber-400'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  <span className="truncate">{file.label}</span>
                </button>
              );
            })}
          </aside>

          <div className="flex min-h-0 flex-1 flex-col bg-slate-950">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs">
              <span className="font-mono-tabular text-slate-400 truncate">
                {activeFile.path}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/15 px-3 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre className="min-h-0 flex-1 overflow-auto p-4 font-mono-tabular text-xs leading-relaxed text-slate-200 select-text">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};

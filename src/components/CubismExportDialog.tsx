import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy } from 'lucide-react';
import { useI18n } from '../i18n/translations';
import { CUBISM_EXPORT_COPY } from '../export/cubismPrompt';

export interface CubismExportSummary {
  prompt: string;
  layerCount: number;
  expressionCount: number;
}

interface CubismExportDialogProps {
  result: CubismExportSummary | null;
  onClose: () => void;
}

/** Shown after the package downloads: the message to paste into the user's own AI, which then follows the package's AGENTS.md. */
export const CubismExportDialog: React.FC<CubismExportDialogProps> = ({ result, onClose }) => {
  const { locale } = useI18n();
  const copy = CUBISM_EXPORT_COPY[locale];
  const [copied, setCopied] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!result) return;
    setCopied(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [result, onClose]);

  const handleCopy = useCallback(async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.prompt);
    } catch {
      // Clipboard API can be blocked (insecure origin, denied permission): fall back to a selection copy.
      textRef.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
  }, [result]);

  if (!result) return null;

  const host = document.getElementById('root') ?? document.body;
  const bleed = document.documentElement.classList.contains('safari-bleed');

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cubism-export-title"
      className={`${bleed ? 'absolute' : 'fixed'} inset-0 z-[80] flex items-center justify-center`}
      style={{
        background: 'rgba(10, 15, 28, 0.44)',
        backdropFilter: 'blur(6px)',
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingRight: 16,
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
        paddingLeft: 16,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[560px] max-h-full rounded-[22px] hig-material-elevated p-4 flex flex-col gap-3 palette-enter">
        <div className="min-w-0">
          <h2 id="cubism-export-title" className="text-[14px] font-semibold leading-tight">
            {copy.dialogTitle}
          </h2>
          <p className="mt-1 text-[12px] leading-snug text-[var(--md-sys-color-on-surface-variant)]">
            {copy.dialogBody(result.layerCount, result.expressionCount)}
          </p>
        </div>
        <textarea
          ref={textRef}
          readOnly
          value={result.prompt}
          aria-label={copy.copy}
          className="w-full min-h-[96px] h-[132px] rounded-[14px] p-3 text-[12px] leading-relaxed resize-none outline-none"
          style={{
            background: 'var(--md-sys-color-surface-container-high)',
            color: 'var(--md-sys-color-on-surface)',
          }}
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="md3-interactive h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer"
            style={{
              background: 'var(--md-sys-color-surface-container-high)',
              color: 'var(--md-sys-color-on-surface)',
            }}
          >
            {copy.close}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="md3-interactive h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer flex items-center gap-1.5"
            style={{
              background: 'var(--md-sys-color-primary)',
              color: 'var(--md-sys-color-on-primary)',
            }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? copy.copied : copy.copy}</span>
          </button>
        </div>
      </div>
    </div>,
    host,
  );
};

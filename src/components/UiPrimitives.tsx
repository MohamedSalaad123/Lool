import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, FolderOpen, Layers, X } from 'lucide-react';

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071B3A]/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} rounded-2xl bg-white dark:bg-[#0B2247] border border-slate-200 dark:border-[#1B3A6B] shadow-2xl my-auto max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#1B3A6B]">
          <h3 className="text-lg font-bold text-[#071B3A] dark:text-white">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#071B3A] dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#132F5C] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">{message}</p>
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#24467B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#132F5C] transition-colors"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-semibold rounded-lg text-white transition-colors ${
            destructive
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-[#1264D8] hover:bg-[#0F53B6]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function StatusText({ status }: { status: string }) {
  const lower = status.toLowerCase();
  const isGood = ['live', 'active', 'healthy', 'completed', 'confirmed by client', 'handed over', 'verified', 'online'].includes(lower);
  const isWarn = ['planning', 'development', 'testing', 'in progress', 'review', 'ready for delivery', 'ready for handover', 'expiring soon', 'backup due', 'maintenance', 'scheduled'].includes(lower);
  const isBad = ['expired', 'critical', 'suspended', 'failed', 'overdue'].includes(lower);

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        isBad
          ? 'text-red-600 dark:text-red-400'
          : isWarn
          ? 'text-[#D97706] dark:text-[#FF9417]'
          : isGood
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-slate-600 dark:text-slate-300'
      }`}
    >
      {isBad ? (
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
      ) : isWarn ? (
        <Clock className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{status}</span>
    </span>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed border-slate-200 dark:border-[#1B3A6B] rounded-xl bg-[#F3F6FA]/60 dark:bg-[#0B2247]/50">
      <div className="w-12 h-12 rounded-xl bg-[#1264D8]/10 dark:bg-[#16B8E8]/15 flex items-center justify-center text-[#1264D8] dark:text-[#16B8E8] mb-4">
        <FolderOpen className="w-6 h-6" />
      </div>
      <h4 className="text-base font-bold text-[#071B3A] dark:text-white mb-1">{title}</h4>
      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mb-5">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="px-4 py-2 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-sm font-semibold transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full rounded-lg bg-slate-100 dark:bg-[#0D254D] border border-slate-200/70 dark:border-[#1B3A6B]/50"
        />
      ))}
    </div>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#071B3A] via-[#0E2F63] to-[#1264D8] text-white p-6 ${className}`}
      >
        <Layers className="w-8 h-8 text-[#16B8E8] mb-2" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-slate-200 text-center line-clamp-1">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/**
 * ShareButton: 会话页面右上角的分享按钮，用于导出 PDF
 *
 * 提供用户友好的 PDF 导出功能，包含：
 * - 漂亮的图标按钮
 * - 加载状态显示
 * - 错误处理和用户反馈
 * - 下载进度提示
 */

import { useState, useCallback } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ChatViewSlotProps } from '../contract/slots.ts'

export interface ShareButtonProps {
  /** 是否正在处理导出 */
  isExporting: boolean
  /** 导出进度（0-100） */
  exportProgress?: number
  /** 点击处理函数 */
  onExport: () => void | Promise<void>
  /** 国际化文本函数 */
  t: ChatViewSlotProps['t']
}

/**
 * 分享按钮组件
 *
 * 功能：
 * - 显示分享/下载图标
 * - 显示加载状态
 * - 显示错误提示
 * - 支持禁用状态
 */
export function ShareButton({
  isExporting,
  exportProgress = 0,
  onExport,
  t,
}: ShareButtonProps) {
  const [error, setError] = useState<string | null>(null)

  const handleClick = useCallback(async () => {
    try {
      setError(null)
      await onExport()
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      console.error('[ShareButton] Export failed:', err)

      // 5秒后自动清除错误信息
      setTimeout(() => setError(null), 5000)
    }
  }, [onExport])

  const buttonDisabled = isExporting
  const ariaLabel = isExporting
    ? t('share.exporting', { progress: Math.round(exportProgress) })
    : t('share.exportToPdf')

  return (
    <div className="dsh-share-button-container">
      <Button
        variant="outline"
        size="sm"
        disabled={buttonDisabled}
        onClick={handleClick}
        aria-label={ariaLabel}
        title={ariaLabel}
        className="dsh-share-button"
      >
        {isExporting ? (
          <span className="dsh-share-button-content">
            <span className="dsh-share-button-spinner" aria-hidden="true" />
            <span className="dsh-share-button-text">
              {t('share.exporting', { progress: Math.round(exportProgress) })}
            </span>
          </span>
        ) : (
          <span className="dsh-share-button-content">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="dsh-share-button-icon"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span className="dsh-share-button-text">{t('share.exportToPdf')}</span>
          </span>
        )}
      </Button>

      {error && (
        <div className="dsh-share-button-error" role="alert" aria-live="polite">
          {t('share.exportError', { message: error })}
        </div>
      )}

      <style>{`
        .dsh-share-button-container {
          position: relative;
          display: inline-block;
        }

        .dsh-share-button {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.375rem 0.75rem;
          border-radius: 0.375rem;
          border: 1px solid #d1d5db;
          background-color: #ffffff;
          color: #374151;
          cursor: pointer;
          transition: all 0.2s ease;
          font-size: 0.875rem;
          font-weight: 500;
        }

        .dsh-share-button:hover:not(:disabled) {
          background-color: #f9fafb;
          border-color: #9ca3af;
        }

        .dsh-share-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .dsh-share-button-content {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        .dsh-share-button-icon {
          flex-shrink: 0;
        }

        .dsh-share-button-spinner {
          width: 1rem;
          height: 1rem;
          border: 2px solid #e5e7eb;
          border-top-color: #3b82f6;
          border-radius: 50%;
          animation: dsh-share-spin 0.6s linear infinite;
        }

        @keyframes dsh-share-spin {
          to {
            transform: rotate(360deg);
          }
        }

        .dsh-share-button-text {
          white-space: nowrap;
        }

        .dsh-share-button-error {
          position: absolute;
          top: calc(100% + 0.5rem);
          right: 0;
          background-color: #fee2e2;
          color: #991b1b;
          padding: 0.5rem 0.75rem;
          border-radius: 0.375rem;
          font-size: 0.75rem;
          white-space: nowrap;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
          z-index: 1000;
          max-width: 300px;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .dsh-share-button-error::before {
          content: '';
          position: absolute;
          top: -0.25rem;
          right: 1rem;
          width: 0;
          height: 0;
          border-left: 0.25rem solid transparent;
          border-right: 0.25rem solid transparent;
          border-bottom: 0.25rem solid #fee2e2;
        }

        /* 暗色主题适配 */
        @media (prefers-color-scheme: dark) {
          .dsh-share-button {
            border-color: #4b5563;
            background-color: #1f2937;
            color: #e5e7eb;
          }

          .dsh-share-button:hover:not(:disabled) {
            background-color: #374151;
            border-color: #6b7280;
          }

          .dsh-share-button-spinner {
            border-color: #374151;
            border-top-color: #60a5fa;
          }

          .dsh-share-button-error {
            background-color: #7f1d1d;
            color: #fecaca;
          }

          .dsh-share-button-error::before {
            border-bottom-color: #7f1d1d;
          }
        }
      `}</style>
    </div>
  )
}

/**
 * PDF Export domain schemas: 请求和响应的数据结构验证
 */

import { z as zod } from 'zod'

/**
 * any2pdf 支持的主题列表
 */
const PDF_THEME_SCHEMA = zod.enum([
  'warm-academic',
  'classic-thesis',
  'tufte',
  'ieee-journal',
  'elegant-book',
  'chinese-red',
  'ink-wash',
  'github-light',
  'nord-frost',
  'ocean-breeze',
])

/**
 * PDF 导出请求 schema
 */
export const PDF_EXPORT_REQUEST_SCHEMA = zod.object({
  /** Markdown 内容 */
  markdown: zod.string().min(1, 'Markdown content is required'),
  /** 文档标题 */
  title: zod.string().optional().default('DeepSeek Harness 会话记录'),
  /** 作者信息 */
  author: zod.string().optional().default('DeepSeek Harness'),
  /** PDF 主题 */
  theme: PDF_THEME_SCHEMA.optional().default('github-light'),
  /** 水印文字 */
  watermark: zod.string().optional(),
  /** 是否包含目录 */
  toc: zod.boolean().optional().default(true),
})

/**
 * PDF 导出响应 schema（用于验证）
 */
export const PDF_EXPORT_RESPONSE_SCHEMA = zod.object({
  /** 是否成功 */
  success: zod.boolean(),
  /** PDF 文件的 base64 编码（成功时） */
  pdfBase64: zod.string().optional(),
  /** 文件名（成功时） */
  filename: zod.string().optional(),
  /** 错误信息（失败时） */
  error: zod.string().optional(),
})

/**
 * 导出类型推断
 */
export type PdfExportRequest = zod.infer<typeof PDF_EXPORT_REQUEST_SCHEMA>
export type PdfExportResponse = zod.infer<typeof PDF_EXPORT_RESPONSE_SCHEMA>

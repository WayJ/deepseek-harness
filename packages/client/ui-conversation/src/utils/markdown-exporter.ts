/**
 * Markdown Exporter: 将 dsh 聊天会话转换为 Markdown 格式，用于 PDF 导出
 *
 * 该模块提供将结构化的聊天会话数据转换为标准 Markdown 格式的功能，
 * 支持 any2pdf 等工具生成高质量的 PDF 文档。
 */

import type { UserMessageNode, AssistantMessageNode, AssistantBlock } from '@deepseek-ai/dsh-client-runtime/client'
import type { ContentBlock } from '@deepseek-ai/dsh-llm/types'

/**
 * 聊天消息节点的联合类型
 */
export type ChatMessageNode = UserMessageNode | AssistantMessageNode

/**
 * 导出配置选项
 */
export interface ExportOptions {
  /** 文档标题（默认使用会话主题） */
  title?: string
  /** 作者信息 */
  author?: string
  /** 是否包含时间戳 */
  includeTimestamps?: boolean
  /** 是否包含元数据（模型信息、token 使用等） */
  includeMetadata?: boolean
  /** PDF 主题（any2pdf 支持的主题） */
  theme?: 'warm-academic' | 'classic-thesis' | 'tufte' | 'ieee-journal' | 'elegant-book' | 'chinese-red' | 'ink-wash' | 'github-light' | 'nord-frost' | 'ocean-breeze'
  /** 水印文字 */
  watermark?: string
}

/**
 * 将 ContentBlock 转换为 Markdown 文本
 */
function contentBlockToMarkdown(block: ContentBlock): string {
  switch (block.type) {
    case 'text':
      return block.text
    case 'image':
      // 图片处理：转换为 Markdown 图片语法，使用 attachment ID 作为引用
      const imageName = block.attachment.name || 'Image'
      const imageId = block.attachment.attachmentId
      return `![${imageName}](attachment://${imageId})`
    case 'tool-call':
      // 工具调用：以代码块格式显示
      return `\`\`\`json
${JSON.stringify(JSON.parse(block.arguments), null, 2)}
\`\`\``
    default:
      return `[Unknown block type: ${(block as { type: string }).type}]`
  }
}

/**
 * 将 AssistantBlock 转换为 Markdown 文本
 */
function assistantBlockToMarkdown(block: AssistantBlock): string {
  switch (block.kind) {
    case 'text':
      return block.text
    case 'reasoning':
      // 推理过程：使用引用块和灰色样式
      return `> 💭 **推理过程**
>
> ${block.text.replace(/\n/g, '\n> ')}`
    case 'image':
      // 图片附件：使用 attachment ID 和名称
      const imageName = block.attachment.name || 'Attachment'
      const imageId = block.attachment.attachmentId
      return `![${imageName}](attachment://${imageId})`
    case 'tool-call':
      // 工具调用：以代码块格式显示
      return `\`\`\`json
Tool: ${block.name}
Arguments: ${block.argsRaw}
\`\`\``
    case 'other':
      // 其他类型：尝试显示基本信息
      if (block.block && typeof block.block === 'object') {
        return `\`\`\`json
${JSON.stringify(block.block, null, 2)}
\`\`\``
      }
      return '[Unknown assistant block]'
    default:
      return `[Unknown assistant block kind: ${(block as { kind: string }).kind}]`
  }
}

/**
 * 将时间戳格式化为可读字符串
 */
function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

/**
 * 将用户消息转换为 Markdown
 */
function userMessageToMarkdown(node: UserMessageNode, includeTimestamp: boolean): string {
  const timestamp = includeTimestamp ? `*${formatTimestamp(node.time)}*` : ''

  // 处理消息内容
  const content = node.content.map(contentBlockToMarkdown).join('\n')

  return `## 👤 用户${timestamp ? ' ' + timestamp : ''}

${content}

`
}

/**
 * 将助手消息转换为 Markdown
 */
function assistantMessageToMarkdown(node: AssistantMessageNode, includeTimestamp: boolean, includeMetadata: boolean): string {
  const timestamp = includeTimestamp ? `*${formatTimestamp(node.time)}*` : ''

  // 构建元数据部分
  let metadata = ''
  if (includeMetadata) {
    const metaParts: string[] = []

    if (node.provenance) {
      metaParts.push(`**模型**: ${node.provenance.provider}/${node.provenance.model}`)
    }

    if (node.requestConfig) {
      const config = node.requestConfig
      if (config.temperature) metaParts.push(`**温度**: ${config.temperature}`)
      if (config.maxTokens) metaParts.push(`**最大 Token**: ${config.maxTokens}`)
    }

    if (node.timing) {
      const timing = node.timing
      if (timing.stepStartTime && timing.completedTime) {
        const duration = ((timing.completedTime - timing.stepStartTime) / 1000).toFixed(2)
        metaParts.push(`**耗时**: ${duration}s`)
      }
    }

    if (metaParts.length > 0) {
      metadata = `\n*${metaParts.join(' | ')}*`
    }
  }

  // 处理消息内容块
  const content = node.blocks.map(assistantBlockToMarkdown).join('\n\n')

  return `## 🤖 Assistant${metadata}${timestamp ? ' ' + timestamp : ''}

${content}

`
}

/**
 * 生成 PDF 前置元数据（YAML frontmatter）
 */
function generateFrontmatter(options: ExportOptions, messageCount: number): string {
  const { title = '国联小新智能体 会话记录', author = '国联小新智能体', theme = 'github-light', watermark } = options

  return `---
title: ${title}
author: ${author}
theme: ${theme}
${watermark ? `watermark: ${watermark}` : ''}
toc: true
---

# ${title}

**会话统计**: ${messageCount} 条消息
**生成时间**: ${formatTimestamp(Date.now())}

---

`
}

/**
 * 将聊天会话转换为 Markdown 格式
 *
 * @param messages - 消息节点数组，按时间顺序排列
 * @param options - 导出配置选项
 * @returns 完整的 Markdown 文档字符串
 */
export function chatToMarkdown(messages: readonly ChatMessageNode[], options: ExportOptions = {}): string {
  const {
    includeTimestamps = true,
    includeMetadata = true,
  } = options

  // 生成文档前置内容
  let markdown = generateFrontmatter(options, messages.length)

  // 遍历所有消息并转换为 Markdown
  for (const message of messages) {
    switch (message.kind) {
      case 'user':
        markdown += userMessageToMarkdown(message, includeTimestamps)
        break
      case 'assistant':
        markdown += assistantMessageToMarkdown(message, includeTimestamps, includeMetadata)
        break
      default:
        // 跳过未知类型的消息
        console.warn(`[MarkdownExporter] Unknown message kind: ${(message as { kind: string }).kind}`)
    }
  }

  // 添加文档结尾
  markdown += `---

*本文档由 国联小新智能体 自动生成，使用 any2pdf 转换为 PDF。*`

  return markdown
}

/**
 * 估算 Markdown 文档的字符数（用于进度显示）
 */
export function estimateMarkdownSize(messages: readonly ChatMessageNode[]): number {
  let size = 0
  for (const message of messages) {
    switch (message.kind) {
      case 'user':
        size += JSON.stringify(message.content).length + 100
        break
      case 'assistant':
        size += JSON.stringify(message.blocks).length + 150
        break
    }
  }
  return size
}

/**
 * 验证消息数据的有效性
 */
export function validateMessages(messages: readonly ChatMessageNode[]): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  if (!Array.isArray(messages)) {
    errors.push('消息数据不是数组')
    return { valid: false, errors }
  }

  for (let i = 0; i < messages.length; i++) {
    const message = messages[i]
    if (!message || typeof message !== 'object') {
      errors.push(`消息 ${i + 1} 不是有效对象`)
      continue
    }

    if (!('kind' in message)) {
      errors.push(`消息 ${i + 1} 缺少 kind 属性`)
    }

    if (message.kind === 'user') {
      if (!('content' in message)) {
        errors.push(`用户消息 ${i + 1} 缺少 content 属性`)
      }
    } else if (message.kind === 'assistant') {
      if (!('blocks' in message)) {
        errors.push(`助手消息 ${i + 1} 缺少 blocks 属性`)
      }
    }
  }

  return { valid: errors.length === 0, errors }
}

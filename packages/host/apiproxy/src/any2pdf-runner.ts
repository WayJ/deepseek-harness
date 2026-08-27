/**
 * any2pdf Runner: 调用 any2pdf Python 脚本生成 PDF
 *
 * 负责与 any2pdf 工具的集成，包括：
 * - Python 环境检查
 * - 依赖验证
 * - any2pdf 脚本调用
 * - 错误处理和重试
 */

import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'

/**
 * any2pdf 配置选项
 */
export interface Any2pdfOptions {
  /** Markdown 内容 */
  markdown: string
  /** 输出文件路径 */
  outputPath: string
  /** 文档标题 */
  title?: string
  /** 作者信息 */
  author?: string
  /** PDF 主题 */
  theme?: string
  /** 水印文字 */
  watermark?: string
  /** 是否包含目录 */
  toc?: boolean
}

/**
 * any2pdf 执行结果
 */
export interface Any2pdfResult {
  /** 是否成功 */
  success: boolean
  /** 生成的 PDF 文件路径（成功时） */
  pdfPath?: string
  /** 错误信息（失败时） */
  error?: string
  /** 错误详情（失败时） */
  errorDetails?: string
}

/**
 * 检查 Python 环境
 */
export async function checkPythonEnvironment(): Promise<{
  available: boolean
  pythonCommand: string
  version?: string
  error?: string
}> {
  const pythonCommands = ['python3', 'python', 'python.exe']

  for (const command of pythonCommands) {
    try {
      const result = await executeCommand(command, ['--version'])
      if (result.success && result.stdout) {
        const version = result.stdout.trim()
        return { available: true, pythonCommand: command, version }
      }
    } catch (_error) {
      // 继续尝试下一个命令
      continue
    }
  }

  return {
    available: false,
    pythonCommand: pythonCommands[0] || 'python3',
    error: 'Python not found. Please install Python 3.7 or higher.',
  }
}

/**
 * 检查 any2pdf 依赖
 */
export async function checkAny2pdfDependencies(): Promise<{
  available: boolean
  missingPackages: string[]
  installCommand?: string
}> {
  const pythonCheck = await checkPythonEnvironment()
  if (!pythonCheck.available) {
    return {
      available: false,
      missingPackages: ['python'],
      installCommand: 'Please install Python 3.7 or higher from https://www.python.org/',
    }
  }

  const requiredPackages = ['reportlab']
  const missingPackages: string[] = []

  for (const pkg of requiredPackages) {
    const result = await executeCommand(pythonCheck.pythonCommand, [
      '-c',
      `import ${pkg}; print('${pkg} is installed')`,
    ])

    if (!result.success) {
      missingPackages.push(pkg)
    }
  }

  if (missingPackages.length > 0) {
    return {
      available: false,
      missingPackages,
      installCommand: `pip install ${missingPackages.join(' ')}`,
    }
  }

  return { available: true, missingPackages: [] }
}

/**
 * 执行命令的辅助函数
 */
async function executeCommand(
  command: string,
  args: string[],
  timeout: number = 30000,
): Promise<{ success: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false

    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGTERM')
    }, timeout)

    const child = spawn(command, args, {
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    })

    child.stdout?.on('data', (data) => {
      stdout += data.toString()
    })

    child.stderr?.on('data', (data) => {
      stderr += data.toString()
    })

    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({
        success: !timedOut && code === 0,
        stdout,
        stderr,
      })
    })

    child.on('error', (error) => {
      clearTimeout(timer)
      resolve({
        success: false,
        stdout,
        stderr: error.message,
      })
    })
  })
}

/**
 * 查找 any2pdf 脚本路径
 */
export function findAny2pdfScript(): string | null {
  // 优先使用全局安装的 any2pdf
  const globalPaths = [
    // Unix-like 系统
    `${homedir()}/.local/bin/lovstudio-any2pdf/scripts/md2pdf.py`,
    '/usr/local/bin/lovstudio-any2pdf/scripts/md2pdf.py',
    // Windows 系统
    `${homedir()}\\AppData\\Local\\Programs\\lovstudio-any2pdf\\scripts\\md2pdf.py`,
    // 当前项目的 node_modules（如果作为开发依赖安装）
    `${process.cwd()}/node_modules/lovstudio-any2pdf/scripts/md2pdf.py`,
  ]

  for (const path of globalPaths) {
    if (existsSync(path)) {
      return path
    }
  }

  return null
}

/**
 * 调用 any2pdf 生成 PDF
 */
export async function runAny2pdf(options: Any2pdfOptions): Promise<Any2pdfResult> {
  try {
    // 检查依赖
    const depsCheck = await checkAny2pdfDependencies()
    if (!depsCheck.available) {
      return {
        success: false,
        error: 'Missing required dependencies',
        errorDetails: `Missing packages: ${depsCheck.missingPackages.join(', ')}\nInstall command: ${depsCheck.installCommand}`,
      }
    }

    // 查找 any2pdf 脚本
    const scriptPath = findAny2pdfScript()
    if (!scriptPath) {
      return {
        success: false,
        error: 'any2pdf script not found',
        errorDetails: 'Please install any2pdf: npx skills add lovstudio/any2pdf -g -y',
      }
    }

    // 确保输出目录存在
    const outputDir = dirname(options.outputPath)
    await mkdir(outputDir, { recursive: true })

    // 构建 any2pdf 命令参数
    const args = [
      scriptPath,
      '--input', '-', // 从 stdin 读取 Markdown
      '--output', options.outputPath,
    ]

    // 添加可选参数
    if (options.title) {
      args.push('--title', options.title)
    }

    if (options.author) {
      args.push('--author', options.author)
    }

    if (options.theme) {
      args.push('--theme', options.theme)
    }

    if (options.watermark) {
      args.push('--watermark', options.watermark)
    }

    if (options.toc !== undefined) {
      args.push('--toc', options.toc.toString())
    }

    // 获取 Python 命令
    const pythonCheck = await checkPythonEnvironment()
    if (!pythonCheck.available) {
      return {
        success: false,
        error: 'Python not available',
        errorDetails: pythonCheck.error || 'Please install Python 3.7 or higher',
      }
    }

    // 执行 any2pdf
    const result = await executeCommand(
      pythonCheck.pythonCommand,
      args,
      120000, // 2 分钟超时
    )

    if (!result.success) {
      return {
        success: false,
        error: 'PDF generation failed',
        errorDetails: result.stderr || 'Unknown error',
      }
    }

    // 验证输出文件
    if (!existsSync(options.outputPath)) {
      return {
        success: false,
        error: 'PDF file not created',
        errorDetails: 'any2pdf completed but output file was not created',
      }
    }

    return {
      success: true,
      pdfPath: options.outputPath,
    }
  } catch (error) {
    return {
      success: false,
      error: 'PDF generation error',
      errorDetails: error instanceof Error ? error.message : String(error),
    }
  }
}

/**
 * 从 Markdown 字符串生成临时文件并调用 any2pdf
 */
export async function markdownToPdf(
  markdown: string,
  options: Omit<Any2pdfOptions, 'markdown' | 'outputPath'> & { tempDir?: string },
): Promise<Any2pdfResult> {
  const { tempDir = `${process.cwd()}/temp`, ...otherOptions } = options
  const timestamp = Date.now()
  const outputPath = `${tempDir}/dsh-export-${timestamp}.pdf`

  return await runAny2pdf({
    markdown,
    outputPath,
    ...otherOptions,
  })
}

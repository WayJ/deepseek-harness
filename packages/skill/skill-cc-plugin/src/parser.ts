/**
 * Claude Code plugin parser
 * 解析 Claude Code plugin 格式并转换为 DSH skill 格式
 */

import { readFile, readdir } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { existsSync } from 'node:fs'
import type {
  ClaudeCodePluginManifest,
  ClaudeCodeSkill,
  ClaudeCodeSkillFrontmatter,
  ClaudeCodePlugin,
} from './types.js'

/**
 * Parse plugin.json manifest file
 */
export async function parsePluginManifest(pluginPath: string): Promise<ClaudeCodePluginManifest | null> {
  const manifestPath = join(pluginPath, '.claude-plugin', 'plugin.json')

  if (!existsSync(manifestPath)) {
    return null
  }

  try {
    const content = await readFile(manifestPath, 'utf-8')
    return JSON.parse(content) as ClaudeCodePluginManifest
  } catch (error) {
    console.error(`Failed to parse plugin manifest at ${manifestPath}:`, error)
    return null
  }
}

/**
 * Parse SKILL.md file and extract frontmatter and content
 */
export async function parseSkillFile(skillPath: string): Promise<ClaudeCodeSkill | null> {
  const skillMdPath = join(skillPath, 'SKILL.md')

  if (!existsSync(skillMdPath)) {
    return null
  }

  try {
    const content = await readFile(skillMdPath, 'utf-8')
    const { frontmatter, content: body } = parseFrontmatter(content)

    const skillName = basename(skillPath)

    return {
      frontmatter: frontmatter as unknown as ClaudeCodeSkillFrontmatter,
      content: body,
      pluginPath: skillPath,
      skillName,
    }
  } catch (error) {
    console.error(`Failed to parse skill file at ${skillMdPath}:`, error)
    return null
  }
}

/**
 * Parse YAML frontmatter from markdown content
 */
export function parseFrontmatter(content: string): { frontmatter: Record<string, unknown>; content: string } {
  const frontmatterRegex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/
  const match = content.match(frontmatterRegex)

  if (!match) {
    return { frontmatter: {}, content }
  }

  const frontmatterText = match[1]
  const body = match[2] ?? ''
  const frontmatter: Record<string, unknown> = {}

  // Simple YAML parser for basic key-value pairs
  if (frontmatterText) {
    const lines = frontmatterText.split('\n')
    let currentKey: string | null = null
    let currentValue: string[] = []

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!line) continue

      const colonIndex = line.indexOf(':')

      if (colonIndex > 0 && !line.startsWith(' ')) {
        // Save previous key-value pair
        if (currentKey) {
          const value = currentValue.join(' ').trim()
          frontmatter[currentKey] = parseYamlValue(value)
        }

        // Start new key-value pair
        currentKey = line.substring(0, colonIndex).trim()
        currentValue = [line.substring(colonIndex + 1).trim()]
      } else if (currentKey && line.trim().length > 0) {
        // Continuation of multi-line value
        currentValue.push(line.trim())
      }
    }

    // Save last key-value pair
    if (currentKey) {
      const value = currentValue.join(' ').trim()
      frontmatter[currentKey] = parseYamlValue(value)
    }
  }

  return { frontmatter, content: body }
}

/**
 * Parse YAML value (handle strings, arrays, and basic types)
 */
function parseYamlValue(value: string): unknown {
  value = value.trim()

  if (!value) {
    return ''
  }

  // Handle quoted strings
  if ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1)
  }

  // Handle arrays (comma-separated values)
  if (value.includes(',')) {
    return value.split(',').map((item) => {
      const trimmed = item.trim()
      // Remove quotes from array items if present
      if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
          (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1)
      }
      return trimmed
    })
  }

  // Handle boolean
  if (value === 'true') return true
  if (value === 'false') return false

  // Handle numbers
  if (!isNaN(Number(value))) {
    return Number(value)
  }

  // Default to string
  return value
}

/**
 * Scan skills directory and load all skills
 */
export async function scanSkillsDirectory(pluginPath: string): Promise<Map<string, ClaudeCodeSkill>> {
  const skillsDir = join(pluginPath, 'skills')
  const skills = new Map<string, ClaudeCodeSkill>()

  if (!existsSync(skillsDir)) {
    return skills
  }

  try {
    const entries = await readdir(skillsDir, { withFileTypes: true })

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }

      const skillPath = join(skillsDir, entry.name)
      const skill = await parseSkillFile(skillPath)

      if (skill) {
        skills.set(entry.name, skill)
      }
    }
  } catch (error) {
    console.error(`Failed to scan skills directory at ${skillsDir}:`, error)
  }

  return skills
}

/**
 * Parse complete Claude Code plugin
 */
export async function parseClaudeCodePlugin(pluginPath: string): Promise<ClaudeCodePlugin | null> {
  const manifest = await parsePluginManifest(pluginPath)

  if (!manifest) {
    return null
  }

  const skills = await scanSkillsDirectory(pluginPath)

  return {
    manifest,
    skills,
    pluginPath,
  }
}

/**
 * Check if a directory is a Claude Code plugin
 */
export async function isClaudeCodePlugin(pluginPath: string): Promise<boolean> {
  const manifestPath = join(pluginPath, '.claude-plugin', 'plugin.json')
  return existsSync(manifestPath)
}

export type { ClaudeCodePlugin, ClaudeCodeSkill }

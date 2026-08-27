/**
 * Claude Code plugin manifest structure
 * 对应 .claude-plugin/plugin.json 文件格式
 */
export interface ClaudeCodePluginManifest {
  name: string
  description: string
  version: string
  author?: {
    name?: string
    email?: string
  }
  homepage?: string
  repository?: string
  license?: string
  keywords?: string[]
}

/**
 * Claude Code skill frontmatter structure
 * 对应 SKILL.md 文件的 YAML frontmatter
 */
export interface ClaudeCodeSkillFrontmatter {
  name: string
  description: string
}

/**
 * Claude Code plugin skill definition
 */
export interface ClaudeCodeSkill {
  frontmatter: ClaudeCodeSkillFrontmatter
  content: string
  resources?: string[]
  pluginPath: string
  skillName: string
}

/**
 * Claude Code plugin structure
 */
export interface ClaudeCodePlugin {
  manifest: ClaudeCodePluginManifest
  skills: Map<string, ClaudeCodeSkill>
  pluginPath: string
}

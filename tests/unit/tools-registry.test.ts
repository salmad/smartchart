import { describe, expect, it } from 'vitest'
import { TOOLS, mcpView, openAiView } from '../../src/engine/tools'

describe('registry', () => {
  it('has the v1 tool set, unique names, no prefixes', () => {
    expect(TOOLS.map((t) => t.name)).toEqual(['whoami', 'list_workspaces', 'get_guide', 'list_templates', 'get_template', 'list_decks', 'create_deck', 'get_deck', 'update_deck', 'share_deck',
      'suggest_template', 'add_image', 'create_slide', 'read_slide', 'update_slide', 'change_template', 'move_slide', 'delete_slide', 'check_slide', 'check_storyline', 'resolve_comment', 'list_versions', 'restore_version',
      'list_docs', 'create_doc', 'get_doc', 'update_doc', 'write_doc_text', 'create_block', 'update_block', 'move_block', 'delete_block', 'check_doc',
      'list_doc_versions', 'restore_doc_version', 'list_doc_comments', 'resolve_doc_comment', 'propose_block',
      'list_roadmaps', 'create_roadmap', 'get_roadmap', 'list_issues', 'get_issue', 'create_issues', 'update_issue', 'move_issue', 'list_changes', 'delete_issue', 'set_fields', 'set_sprints', 'write_issue_body', 'add_issue_comment', 'move_page'])
  })
  it('every input closes additional properties at the top', () => {
    for (const t of TOOLS) expect(t.input.additionalProperties, t.name).toBe(false)
  })
  it('the three views agree (published contract: only additions allowed)', () => {
    expect(TOOLS.map(mcpView)).toMatchSnapshot()
    expect(TOOLS.map((t) => openAiView(t).function.parameters)).toEqual(TOOLS.map((t) => mcpView(t).inputSchema))
  })
})

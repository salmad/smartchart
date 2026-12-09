import { describe, expect, it } from 'vitest'
import { TOOLS, mcpView, openAiView } from '../../src/engine/tools'

describe('registry', () => {
  it('has the v1 tool set, unique names, no prefixes', () => {
    expect(TOOLS.map((t) => t.name)).toEqual(['whoami', 'list_workspaces', 'get_guide', 'list_templates', 'get_template', 'list_decks', 'create_deck', 'get_deck', 'update_deck', 'share_deck',
      'suggest_template', 'add_image', 'create_slide', 'read_slide', 'update_slide', 'change_template', 'move_slide', 'delete_slide', 'add_alternatives', 'choose_alternative', 'check_slide', 'check_storyline', 'resolve_comment', 'list_versions', 'restore_version',
      'list_docs', 'create_doc', 'get_doc', 'update_doc', 'write_doc_text', 'create_block', 'update_block', 'move_block', 'delete_block', 'check_doc',
      'list_doc_versions', 'restore_doc_version', 'list_doc_comments', 'resolve_doc_comment', 'propose_block',
      'list_tables', 'create_table', 'get_table', 'list_rows', 'get_row', 'write_rows', 'set_table', 'write_row_text', 'add_row_comment', 'write_pivot', 'get_pivot', 'list_changes', 'recalculate', 'move_page'])
  })
  it('every input closes additional properties at the top', () => {
    for (const t of TOOLS) expect(t.input.additionalProperties, t.name).toBe(false)
  })
  it('the three views agree (published contract: only additions allowed)', () => {
    expect(TOOLS.map(mcpView)).toMatchSnapshot()
    expect(TOOLS.map((t) => openAiView(t).function.parameters)).toEqual(TOOLS.map((t) => mcpView(t).inputSchema))
  })
})

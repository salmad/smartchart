/* Link pills in the read view: a bare address is a pill; one that points at a page of this app shows that page's name. */
import { test, expect } from '@playwright/test'

test('a pill to an Occam page shows its kind and name; another site shows its address', async ({ page }) => {
  await page.addInitScript(() => {
    const text = ['---', 'title: Research', '---', '', '## Sources {#sources}', '', `Our plan: ${location.origin}/doc/doc_plan and https://www.github.com/salmad/smartchart.`, ''].join('\n')
    const plan = ['---', 'title: Launch plan', '---', '', 'Plan.', ''].join('\n')
    localStorage.setItem('smartchart.devAccount', '1'); localStorage.setItem('smartchart.agentNudge.dismissed.dev', '1')
    localStorage.setItem('smartchart.docs.v1', JSON.stringify({
      doc_r: { id: 'doc_r', name: 'Research', text, updated: 2, workspaceId: 'ws_local' },
      doc_plan: { id: 'doc_plan', name: 'Launch plan', text: plan, updated: 1, workspaceId: 'ws_local' },
    }))
  })
  await page.goto('/doc/doc_r')
  const pills = page.locator('.doc .pill')
  await expect(pills).toHaveCount(2)
  await expect(pills.nth(0)).toHaveText('Launch plan')
  await expect(pills.nth(0).locator('svg')).toHaveClass(/lucide-file-text/)
  await expect(pills.nth(1)).toHaveText('github.com/salmad/smartchart')
  await expect(pills.nth(1).locator('svg')).toHaveClass(/lucide-link-2/)
  await expect(pills.nth(1)).toHaveAttribute('target', '_blank')
})

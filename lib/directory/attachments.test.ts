import { describe, expect, it } from 'vitest'
import {
  ATTACHMENT_LIMITS,
  buildStoragePath,
  checkAttachments,
  cleanFileName,
  extensionOf,
  isAttachmentPathFor,
  storageName,
} from './attachments'

const MB = 1024 * 1024
const CHAMBER = 'e259c8f8-018b-41ed-a203-b7a3acd7c51e'
const BATCH = '9c1f0f4e-6a2b-4f5a-9d1e-2f7a3b8c4d5e'

describe('checkAttachments', () => {
  it('accepts a normal scanned agreement', () => {
    expect(checkAttachments([{ name: 'tenancy-draft.pdf', size: 2 * MB, type: 'application/pdf' }])).toEqual({
      ok: true,
    })
  })

  it('accepts an Office file whose browser sends a generic type', () => {
    expect(
      checkAttachments([
        {
          name: 'offer.docx',
          size: 300 * 1024,
          type: 'application/octet-stream',
        },
      ])
    ).toEqual({ ok: true })
  })

  it('refuses a file over the per-file cap and names the size', () => {
    const result = checkAttachments([{ name: 'scan.pdf', size: 6 * MB, type: 'application/pdf' }])
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain('too large')
      expect(result.error).toContain('6MB')
    }
  })

  it('refuses more files than the cap', () => {
    const files = Array.from({ length: ATTACHMENT_LIMITS.maxFiles + 1 }, (_, i) => ({
      name: `doc-${i}.pdf`,
      size: 1000,
      type: 'application/pdf',
    }))
    const result = checkAttachments(files)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain(String(ATTACHMENT_LIMITS.maxFiles))
  })

  it('refuses a total over the message cap', () => {
    const files = Array.from({ length: 4 }, (_, i) => ({
      name: `part-${i}.pdf`,
      size: 4 * MB,
      type: 'application/pdf',
    }))
    const result = checkAttachments(files)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('add up to')
  })

  it('refuses an executable dressed as a document', () => {
    const result = checkAttachments([{ name: 'invoice.pdf.exe', size: 1024, type: 'application/pdf' }])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('invoice.pdf.exe')
  })

  it('refuses a name whose extension contradicts the declared type', () => {
    const result = checkAttachments([{ name: 'photo.pdf', size: 1024, type: 'image/png' }])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('does not look like')
  })

  it('refuses an empty file', () => {
    expect(checkAttachments([{ name: 'empty.pdf', size: 0, type: 'application/pdf' }]).ok).toBe(false)
  })

  it('treats no attachments as valid', () => {
    expect(checkAttachments([])).toEqual({ ok: true })
  })
})

describe('cleanFileName', () => {
  it('drops any directory part a caller tries to send', () => {
    expect(cleanFileName('../../etc/passwd.pdf')).toBe('passwd.pdf')
    expect(cleanFileName('C:\\Users\\me\\title.pdf')).toBe('title.pdf')
  })

  it('keeps spaces, dots and accents but strips control characters', () => {
    expect(cleanFileName('Cession de Créance 2026.pdf')).toBe('Cession de Créance 2026.pdf')
    expect(cleanFileName('a\u0000b.pdf')).toBe('a_b.pdf')
  })

  it('never returns an empty name', () => {
    expect(cleanFileName('   ')).toBe('attachment')
  })
})

describe('storage paths', () => {
  it('puts the file under its side, chamber and batch, numbered by position', () => {
    expect(buildStoragePath('client', CHAMBER, BATCH, 0, 'Tenancy Draft.pdf')).toBe(
      `client/${CHAMBER}/${BATCH}/1-Tenancy-Draft.pdf`
    )
    expect(buildStoragePath('firm', CHAMBER, BATCH, 1, 'Reply.pdf')).toBe(
      `firm/${CHAMBER}/${BATCH}/2-Reply.pdf`
    )
  })

  it('keeps the extension but limits the stem', () => {
    const name = `${'a'.repeat(120)}.pdf`
    expect(storageName(1, name)).toBe(`2-${'a'.repeat(60)}.pdf`)
  })

  it('extracts a lowercase extension', () => {
    expect(extensionOf('Report.PDF')).toBe('pdf')
    expect(extensionOf('noextension')).toBe('')
  })
})

describe('isAttachmentPathFor', () => {
  it('accepts a path on the same side, in this chamber folder', () => {
    expect(isAttachmentPathFor('client', CHAMBER, `client/${CHAMBER}/${BATCH}/1-a.pdf`)).toBe(true)
    expect(isAttachmentPathFor('firm', CHAMBER, `firm/${CHAMBER}/${BATCH}/1-a.pdf`)).toBe(true)
  })

  it('refuses the other side of the conversation', () => {
    expect(isAttachmentPathFor('firm', CHAMBER, `client/${CHAMBER}/${BATCH}/1-a.pdf`)).toBe(false)
    expect(isAttachmentPathFor('client', CHAMBER, `firm/${CHAMBER}/${BATCH}/1-a.pdf`)).toBe(false)
  })

  it('refuses another chamber folder', () => {
    const other = '11111111-2222-3333-4444-555555555555'
    expect(isAttachmentPathFor('client', CHAMBER, `client/${other}/${BATCH}/1-a.pdf`)).toBe(false)
  })

  it('refuses traversal and unexpected shapes', () => {
    expect(isAttachmentPathFor('client', CHAMBER, `client/${CHAMBER}/../../etc/passwd`)).toBe(false)
    expect(isAttachmentPathFor('client', CHAMBER, `client/${CHAMBER}/${BATCH}`)).toBe(false)
    expect(isAttachmentPathFor('client', CHAMBER, 'listing/foo.pdf')).toBe(false)
  })
})

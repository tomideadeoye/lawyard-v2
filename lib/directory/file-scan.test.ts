import { describe, expect, it } from 'vitest'
import { inspectAttachment } from './file-scan'

const pdf = (body = '') => Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n${body}\n%%EOF`, 'latin1')

describe('inspectAttachment', () => {
  it('accepts a plain PDF', () => {
    expect(inspectAttachment(pdf(), 'pdf')).toEqual({ ok: true })
  })

  it('refuses a PDF carrying JavaScript', () => {
    const result = inspectAttachment(pdf('<</OpenAction 4 0 R /JS (app.alert(1))>>'), 'pdf')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toContain('scripts')
  })

  it('accepts a PDF whose OpenAction is only an initial view', () => {
    expect(inspectAttachment(pdf('<</OpenAction [3 0 R /FitH]>>'), 'pdf')).toEqual({ ok: true })
  })

  it('refuses a PDF with an XFA form', () => {
    expect(inspectAttachment(pdf('<</XFA 5 0 R>>'), 'pdf').ok).toBe(false)
  })

  it('refuses a PDF with an embedded file', () => {
    expect(inspectAttachment(pdf('<</Type /EmbeddedFile>>'), 'pdf').ok).toBe(false)
  })

  it('refuses a PDF with a launch action', () => {
    expect(inspectAttachment(pdf('<</S /Launch /F (cmd.exe)>>'), 'pdf').ok).toBe(false)
  })

  it('accepts a PDF that merely mentions JavaScript as body text', () => {
    // No leading slash: a document discussing the subject is not a script.
    expect(inspectAttachment(pdf('<</Title (Notes on JavaScript)>>'), 'pdf')).toEqual({ ok: true })
  })

  it('refuses bytes that contradict the extension', () => {
    const exe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'latin1')
    const result = inspectAttachment(exe, 'pdf')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toContain('do not match')
  })

  it('refuses a docx carrying a macro project', () => {
    const zip = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('word/vbaProject.bin', 'latin1'),
    ])
    const result = inspectAttachment(zip, 'docx')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toContain('macros')
  })

  it('accepts a docx with no macro project', () => {
    const zip = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('word/document.xml', 'latin1'),
    ])
    expect(inspectAttachment(zip, 'docx')).toEqual({ ok: true })
  })

  it('refuses an OLE document that contains a macro stream', () => {
    const ole = Buffer.concat([
      Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
      Buffer.from('M\u0000a\u0000c\u0000r\u0000o\u0000s\u0000', 'latin1'),
    ])
    expect(inspectAttachment(ole, 'doc').ok).toBe(false)
  })

  it('accepts a JPEG with the right header', () => {
    expect(inspectAttachment(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]), 'jpg')).toEqual({ ok: true })
  })

  it('refuses a PNG that is not a PNG', () => {
    expect(inspectAttachment(Buffer.from('GIF89a....'), 'png').ok).toBe(false)
  })

  it('refuses a text file containing null bytes', () => {
    expect(inspectAttachment(Buffer.from([0x61, 0x00, 0x62]), 'txt').ok).toBe(false)
    expect(inspectAttachment(Buffer.from('plain text'), 'txt')).toEqual({ ok: true })
  })

  it('refuses an empty file', () => {
    expect(inspectAttachment(Buffer.alloc(0), 'pdf').ok).toBe(false)
  })
})

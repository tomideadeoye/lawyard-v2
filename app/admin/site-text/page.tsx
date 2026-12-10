import type { Metadata } from 'next'
import { getAdminClient } from '@/lib/supabase/admin-auth'
import { SITE_TEXT_DEFAULTS } from '@/lib/site-text'
import { saveSiteText, createSiteText, resetSiteText } from './actions'

export const metadata: Metadata = {
  title: 'Site text | Lawyard Admin',
}

export const dynamic = 'force-dynamic'

interface Row {
  key: string
  value: string
  label: string
  area: string
  updated_at: string | null
}

export default async function SiteTextPage() {
  const { supabase } = await getAdminClient()

  const { data, error } = await supabase
    .from('site_text')
    .select('key, value, label, area, updated_at')
    .order('area')
    .order('key')

  const rows = (data ?? []) as Row[]
  const areas = [...new Set(rows.map((row) => row.area))]

  return (
    <div className="max-w-4xl space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900">Site text</h1>
        <p className="text-sm text-slate-500 max-w-2xl">
          The words on the public site, without a deploy. Edit a line and save; the next
          page view shows it. Each line has a built-in default, so clearing a row is safe —
          the site goes back to what it shipped with.
        </p>
        <p className="text-xs text-slate-500 max-w-2xl">
          Only the lines below are wired to a page. Adding a new key here does not put it
          on the site — a developer has to reference it first, so add one only when you
          are working with someone.
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load site text: {error.message}. The table may not be applied on this
          environment.
        </div>
      )}

      {areas.map((area) => (
        <section key={area} className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500">
            {area}
          </h2>

          {rows
            .filter((row) => row.area === area)
            .map((row) => {
              const isDefault = SITE_TEXT_DEFAULTS[row.key] === row.value
              return (
                <div
                  key={row.key}
                  className="rounded-xl border border-border bg-white p-4 shadow-sm"
                >
                  <div className="mb-2 flex items-baseline justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                      <code className="text-[11px] text-slate-500">{row.key}</code>
                    </div>
                    {!isDefault && (
                      <form action={resetSiteText}>
                        <input type="hidden" name="key" value={row.key} />
                        <button
                          type="submit"
                          className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-900"
                        >
                          Reset to default
                        </button>
                      </form>
                    )}
                  </div>

                  <form action={saveSiteText} className="space-y-2">
                    <input type="hidden" name="key" value={row.key} />
                    <textarea
                      name="value"
                      defaultValue={row.value}
                      rows={row.value.length > 140 ? 4 : 2}
                      className="w-full rounded-lg border border-border bg-[#F8FAFC] px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#111129]"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        {row.updated_at
                          ? `Last edited ${new Date(row.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
                          : 'Never edited'}
                      </span>
                      <button
                        type="submit"
                        className="rounded-md bg-[#111129] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e1e4a]"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                </div>
              )
            })}
        </section>
      ))}

      <section className="space-y-3 rounded-xl border border-border bg-white p-4 shadow-sm">
        <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500">
          Add a key
        </h2>
        <p className="text-xs text-slate-500">
          For a line a developer is about to wire. Nothing appears on the site until then.
        </p>
        <form action={createSiteText} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            name="key"
            placeholder="area.name"
            required
            pattern="[A-Za-z0-9]+(\.[A-Za-z0-9]+)+"
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <input
            name="label"
            placeholder="What this line is, in plain words"
            required
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <input
            name="area"
            placeholder="area (directory, about, footer…)"
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <input
            name="value"
            placeholder="The text"
            required
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <div className="md:col-span-2">
            <button
              type="submit"
              className="rounded-md bg-[#111129] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e1e4a]"
            >
              Add key
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

import Link from 'next/link'
import { ListingAvatar } from './ListingAvatar'

interface FirmCardProps {
  id: string
  name: string
  focus?: string | null
  location?: string | null
  image?: string | null
  featured?: boolean
}

export function FirmCard({ id, name, focus, location, image, featured }: FirmCardProps) {
  return (
    <Link
      href={`/chamber/${id}`}
      className="group flex items-start gap-4 rounded-xl border border-border/60 bg-card p-5 no-underline transition-colors hover:border-accent/50 hover:bg-accent/[0.02]"
    >
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/40 bg-muted">
        <ListingAvatar src={image ?? undefined} name={name} type="chamber" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-bold text-foreground transition-colors group-hover:text-accent">
            {name}
          </h3>
          {featured && (
            <span className="shrink-0 rounded bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-foreground">
              Featured
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
          {focus || 'Law firm'}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {location && <span>{location}</span>}
          <span className="font-semibold text-foreground transition-colors group-hover:text-accent">
            View firm →
          </span>
        </div>
      </div>
    </Link>
  )
}

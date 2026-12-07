import Link from 'next/link'
import { LEGISLATIONS } from '@/lib/legislations'
import styles from './legislations-shelf.module.css'

// Select two different subsets of legislations for the two rows.
const ROW_1_ITEMS = LEGISLATIONS.slice(0, 18)
const ROW_2_ITEMS = LEGISLATIONS.slice(18, 36)

function LegislationCard({
  item,
  compact,
}: {
  item: { id: string; title: string }
  compact: boolean
}) {
  return (
    <Link
      href={`/shop?search=${encodeURIComponent(item.title)}`}
      className={compact ? styles.cardCompact : styles.cardFull}
    >
      {!compact && (
        <span className={styles.mark} aria-hidden>
          <span className={styles.markRing}>L</span>
          <span className={styles.markWord}>LAWYARD</span>
        </span>
      )}

      <span className={compact ? styles.titleCompact : styles.titleFull}>{item.title}</span>
    </Link>
  )
}

/**
 * The law shelf.
 *
 * Server-rendered and CSS-animated: the titles are in the HTML for crawlers and
 * the drift costs no JavaScript. `compact` is the front page, where Tobi asked
 * for the titles to become thumbnails and give the space to advertisers.
 */
export default function LegislationsCarousel({ compact = false }: { compact?: boolean }) {
  // The track is repeated twice so translateX(-50%) loops without a seam.
  const row1 = [...ROW_1_ITEMS, ...ROW_1_ITEMS]
  const row2 = [...ROW_2_ITEMS, ...ROW_2_ITEMS]

  return (
    <div className={styles.shelf}>
      <div className={styles.row}>
        <div className={styles.track}>
          {row1.map((item, index) => (
            <LegislationCard key={`r1-${item.id}-${index}`} item={item} compact={compact} />
          ))}
        </div>
      </div>

      <div className={styles.row}>
        <div className={styles.trackReverse}>
          {row2.map((item, index) => (
            <LegislationCard key={`r2-${item.id}-${index}`} item={item} compact={compact} />
          ))}
        </div>
      </div>
    </div>
  )
}

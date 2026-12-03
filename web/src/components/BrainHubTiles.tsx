import Glyph from './BrainHubGlyphs'
import Icon from './BrainHubIcons'
import { CHIPS, TILES } from './brainHubTileData'
import './brainHubArt.css'

// Five calm tiles in a grid (the first is wider), then a slim row of chips.
export default function BrainHubTiles() {
  return (
    <div>
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6 lg:gap-6">
        {TILES.map((t, i) => (
          <li key={t.id} className={`bh-tile flex items-center gap-5 rounded-2xl border border-dark-border-medium bg-gradient-to-br from-dark-bg-secondary to-dark-bg-primary p-5 sm:p-6 ${t.span} ${i === 0 || i === 4 ? 'sm:col-span-2' : ''}`} style={{ ['--t' as string]: t.tone }}>
            <span className="shrink-0"><Glyph id={t.id} tone={t.tone} size={i === 0 ? 104 : 80} /></span>
            <div className="min-w-0">
              <h3 className={`font-semibold leading-tight tracking-tight ${i === 0 ? 'text-2xl' : 'text-xl'}`}>{t.title}</h3>
              <p className="mt-2 text-base leading-snug text-dark-text-secondary">{t.line}</p>
            </div>
          </li>
        ))}
      </ul>
      <ul className="mt-7 flex flex-wrap gap-3" aria-label="More features">
        {CHIPS.map(c => (
          <li key={c.title} className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg border border-dark-border-medium bg-dark-bg-primary px-4 py-2 text-sm font-medium">
            <Icon name={c.icon} className="h-5 w-5 text-primary-400" />
            {c.title}
          </li>
        ))}
      </ul>
    </div>
  )
}

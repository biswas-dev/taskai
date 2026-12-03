import Glyph from './BrainHubGlyphs'
import Icon from './BrainHubIcons'
import { CHIPS, TILES } from './brainHubTileData'
import './brainHubArt.css'

// Five sticker tiles in a loose grid (the first is wider, each leans a little), then a slim row of chips.
export default function BrainHubTiles() {
  return (
    <div>
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6 lg:gap-6">
        {TILES.map((t, i) => (
          <li key={t.id} className={`bh-tile flex items-center gap-5 rounded-[30px] p-5 pl-4 sm:p-7 sm:pl-5 ${t.span} ${t.tilt} ${i === 0 || i === 4 ? 'sm:col-span-2' : ''}`} style={{ background: `color-mix(in srgb, ${t.tone} 17%, var(--bh-device))` }}>
            <span className="-my-6 shrink-0 max-sm:[&>svg]:!h-[88px] max-sm:[&>svg]:!w-[88px] -rotate-6 drop-shadow-[4px_5px_0_var(--bh-shade)]"><Glyph id={t.id} tone={t.tone} size={i === 0 ? 150 : 116} /></span>
            <div className="min-w-0">
              <h3 className={`font-black leading-tight tracking-tight ${i === 0 ? 'text-3xl' : 'text-2xl'}`}>{t.title}</h3>
              <p className="mt-2 text-lg leading-snug text-dark-text-secondary">{t.line}</p>
            </div>
          </li>
        ))}
      </ul>
      <ul className="mt-7 flex flex-wrap gap-3" aria-label="More features">
        {CHIPS.map(c => (
          <li key={c.title} className="bh-chipbar inline-flex min-h-[44px] items-center gap-2.5 rounded-full border-2 border-dark-border-strong bg-dark-bg-primary px-4 py-2 text-sm font-semibold">
            <Icon name={c.icon} className="h-5 w-5 text-primary-400" />
            {c.title}
          </li>
        ))}
      </ul>
    </div>
  )
}

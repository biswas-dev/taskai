import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/BrainHubIcons'

const examples = [
  { name: 'Design', audience: 'Project team', title: 'Use the new color tokens', body: 'The mobile app and the dashboard now use the same palette.', children: ['Mobile', 'Dashboard'] },
  { name: 'Engineering', audience: 'Project team', title: 'Run the fast tests first', body: 'The unit tests catch most build errors before the full test suite starts.', children: ['API', 'Web'] },
  { name: 'My notes', audience: 'Only you', title: 'Try the offline setup', body: 'Start a session on the laptop without connecting a TaskAI account.', children: [] },
]

export default function HubLanding() {
  const [selected, select] = useState(0)
  const example = examples[selected]
  return <div className="min-h-screen bg-[#080e11] text-[#f1f7f6]" style={{backgroundImage:'radial-gradient(ellipse at 75% 30%, #113735 0%, transparent 48%)'}}>
    <div className="mx-auto max-w-6xl px-5 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <div className="flex items-center gap-2 font-semibold"><Icon name="memory" className="h-8 w-8 text-[#72ebc4]" />Brain Hub</div>
        <nav className="flex gap-5 text-sm"><a className="hidden self-center text-[#bdd2d0] hover:underline sm:block" href="https://taskai.cc/brain-hub">Setup guide</a><Link className="rounded-full border border-white/25 px-5 py-2 hover:bg-white/10" to="/login">Sign in</Link></nav>
      </header>
      <main>
        <div className="grid items-center gap-12 pb-14 pt-12 sm:py-24 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="mb-5 font-mono text-xs uppercase tracking-[.18em] text-[#72ebc4]">Open source · Local first</p>
            <h1 className="text-5xl font-semibold leading-[1.04] tracking-[-.055em] sm:text-7xl">Your agents.<br/>Your machines.<br/><span className="text-[#72ebc4]">One Hub.</span></h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-[#bdd2d0]">Start a coding session on your Mac. Pick it up on your phone. Give your team the lessons that belong to their project.</p>
            <div className="mt-8 flex flex-wrap gap-3 text-sm font-semibold">
              <a href="https://taskai.cc/brain-hub#brain-hub-download" className="flex items-center gap-2 rounded-full bg-[#72ebc4] px-5 py-3 text-[#08221f] hover:bg-[#99f7d8]"><Icon name="download" className="h-4 w-4" />Get Brain Hub</a>
              <Link to="/login" className="rounded-full border border-white/25 px-5 py-3 hover:bg-white/10">Continue with TaskAI →</Link>
            </div>
            <p className="mt-4 text-sm text-[#a0b6b6]">No account needed for local use.</p>
          </div>
          <section aria-label="Project memory example" className="min-w-0 rounded-3xl border border-[#335653] bg-[#0b1519] p-4 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold"><span className="flex items-center gap-2"><Icon className="h-5 w-5 text-[#72ebc4]" name="memory" />Memory</span><span className="rounded-full border border-white/15 px-3 py-1 font-mono text-xs font-normal text-[#bdd2d0]">Preview</span></div>
            <div className="my-6 flex flex-wrap gap-1 rounded-xl bg-black/25 p-1">
              {examples.map((item, i) => <button key={item.name} aria-pressed={selected === i} onClick={() => select(i)} className="flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-sm text-[#bdd2d0] aria-pressed:bg-[#24413e] aria-pressed:text-white">{item.name}</button>)}
            </div>
            <div aria-live="polite" className="min-h-56 rounded-2xl border border-white/10 bg-[#121f24] p-5">
              <div className="flex items-center gap-2 text-sm text-[#72ebc4]"><Icon className="h-4 w-4" name={example.children.length ? 'globe' : 'key'} />{example.audience}</div>
              <h2 className="mt-4 text-xl font-semibold">{example.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#bdd2d0]">{example.body}</p>
              <div className="mt-5 flex gap-2">{example.children.map(name => <span className="rounded-md bg-white/5 px-3 py-1 text-xs text-[#bdd2d0]" key={name}>{name}</span>)}</div>
            </div>
            <p className="mt-5 text-center text-sm text-[#a0b6b6]">Select a category to see who can read it.</p>
          </section>
        </div>
        <div className="grid gap-7 border-t border-white/10 py-10 sm:grid-cols-3">
          {([
            ['terminal', 'On your machine', 'Keep sessions and local notes on your Hub. Use the app without TaskAI.'],
            ['desktop', 'Across your Hubs', 'Pair your machines to share private lessons. Connect TaskAI to sync your account.'],
            ['memory', 'With your project', 'Map a category once. New lessons go to that project’s members. Leave any category unmapped to keep it private.'],
          ] as const).map(([icon, title, body]) => <section key={title}><Icon name={icon} className="mb-4 h-6 w-6 text-[#72ebc4]" /><h2 className="font-semibold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-[#a0b6b6]">{body}</p></section>)}
        </div>
      </main>
    </div>
  </div>
}

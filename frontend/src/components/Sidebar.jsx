import { NavLink } from 'react-router-dom'

const NAV_ITEMS = [
  { to: '/',          label: 'Digital Twin',    subtitle: 'War Room',    icon: '🏭' },
  { to: '/analytics', label: 'AI Cognitive Lab', subtitle: 'XAI · RUL', icon: '🧠' },
  { to: '/market',    label: 'Energy Market',   subtitle: 'Blockchain',  icon: '⚡' },
  { to: '/ledger',    label: 'Trust Ledger',    subtitle: 'Blocks',      icon: '🔗' },
  { to: '/security',  label: 'Cyber-Security',  subtitle: 'Audit',       icon: '🛡' },
  { to: '/self-healing', label: 'Self-Healing', subtitle: 'IEEE 33-Bus', icon: '🔧' },
]

function SidebarLink({ to, label, subtitle, icon }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        [
          'flex items-center gap-3 rounded-lg px-3 py-2.5 transition-all',
          isActive
            ? 'bg-carbon-light text-matrix-green border-l-2 border-matrix-green shadow-matrix-glow/30'
            : 'text-slate-400 hover:bg-carbon-light/80 hover:text-slate-200',
        ].join(' ')
      }
    >
      <span className="text-base leading-none shrink-0">{icon}</span>
      <div>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-[10px] text-slate-500 uppercase tracking-wider">{subtitle}</span>
      </div>
    </NavLink>
  )
}

export default function Sidebar() {
  return (
    <aside className="w-56 bg-war-bg bg-matrix-grid border-r border-slate-800/60 flex flex-col shrink-0">
      <div className="px-4 py-6 border-b border-slate-800/60">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-panel/60 border border-matrix-green/40 flex items-center justify-center shadow-matrix-glow">
            <div className="h-4 w-4 border-2 border-matrix-green rounded-sm rotate-45" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-100">NEURON-Grid</div>
            <div className="text-[10px] text-matrix-green/60 uppercase tracking-widest">Digital Twin Platform</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => (
          <SidebarLink key={item.to} {...item} />
        ))}
      </nav>
      <div className="px-4 py-3 border-t border-slate-800/60 text-[10px] text-slate-600 uppercase tracking-wider">
        Secure Telemetry · v2.0
      </div>
    </aside>
  )
}

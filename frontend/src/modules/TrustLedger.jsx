import { useState, useEffect } from 'react'
import { useGridContext } from '../context/GridContext.jsx'
import { motion, AnimatePresence } from 'framer-motion'

const API_BASE = import.meta.env.VITE_GRID_API_URL || 'http://localhost:8000'

function truncateHash(h) {
  if (!h) return '—'
  return `${h.slice(0, 12)}…${h.slice(-8)}`
}

function BlockRow({ block, isExpanded, onToggle }) {
  const broken = block.broken ?? false
  const data = block.data ?? block

  return (
    <div className="rounded-lg border border-slate-800 overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className={`w-full flex items-center justify-between gap-4 px-4 py-3 text-left transition-colors ${
          broken
            ? 'bg-red-500/10 border-red-500/50 hover:bg-red-500/15'
            : 'bg-panel/50 hover:bg-panel/70'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`shrink-0 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${
              broken
                ? 'bg-red-500/20 text-red-400 border border-red-500/50'
                : 'bg-matrix-green/10 text-matrix-green border border-matrix-green/50'
            }`}
          >
            {broken ? 'CHAIN BROKEN' : 'Valid'} #{block.step ?? block.index}
          </span>
          <span className="font-mono text-xs text-slate-400 truncate">
            {truncateHash(block.hash ?? block.current_hash)}
          </span>
        </div>
        <span className="text-[10px] text-slate-500 shrink-0">
          {block.timestamp?.replace('T', ' ').slice(0, 19)}
        </span>
        <span
          className={`shrink-0 text-lg ${isExpanded ? 'rotate-180' : ''} transition-transform`}
        >
          ▼
        </span>
      </button>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-800 p-4 space-y-4 bg-war-bg">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                  Merkle Root
                </span>
                <p className="mt-1 font-mono text-xs text-matrix-green break-all">
                  {block.merkleRoot ?? block.merkle_root ?? '—'}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-500">
                  Raw Data Payload
                </span>
                <pre className="mt-1 p-3 rounded bg-panel overflow-x-auto text-[10px] text-slate-300 max-h-48 overflow-y-auto">
                  {JSON.stringify(
                    typeof data === 'object' && data !== null ? data : { raw: block },
                    null,
                    2
                  )}
                </pre>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function TrustLedger() {
  const { ledger, chainBroken } = useGridContext()
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState(new Set())
  const [apiBlocks, setApiBlocks] = useState([])
  const [searchResults, setSearchResults] = useState([])

  // Use ledger from WebSocket (real-time) or fallback to API
  const displayBlocks = search
    ? searchResults.map((b) => ({
        ...b,
        step: b.index,
        hash: b.current_hash,
        merkleRoot: b.merkle_root,
        data: b.data,
      }))
    : ledger.length > 0
      ? ledger
      : apiBlocks.map((b) => ({
          ...b,
          step: b.index,
          hash: b.current_hash,
          merkleRoot: b.merkle_root,
        }))

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/chain/blocks?limit=50`)
        const json = await res.json()
        setApiBlocks(json.blocks ?? [])
      } catch {
        setApiBlocks([])
      }
    }
    load()
    const interval = setInterval(load, 2000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([])
      return
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_BASE}/chain/blocks/search?q=${encodeURIComponent(search)}`
        )
        const json = await res.json()
        setSearchResults(json.blocks ?? [])
      } catch {
        setSearchResults([])
      }
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const toggleExpand = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="h-full flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-matrix-green">Trust Ledger</h1>
          <p className="text-sm text-slate-500">Blockchain explorer — searchable, expandable blocks</p>
        </div>
        <div className="flex items-center gap-2">
          {chainBroken && (
            <span className="rounded-lg border border-red-500/70 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-400">
              CHAIN BROKEN
            </span>
          )}
          <span className="text-xs text-slate-500">{displayBlocks.length} blocks</span>
        </div>
      </header>

      <div className="flex gap-4">
        <input
          type="text"
          placeholder="Search by hash or index…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 rounded-lg border border-slate-700 bg-panel px-4 py-2 text-sm text-slate-200 placeholder-slate-500 focus:border-matrix-green focus:outline-none"
        />
      </div>

      <div className="flex-1 overflow-auto space-y-2">
        {displayBlocks.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500 rounded-xl border border-dashed border-slate-700">
            Waiting for blocks… {search && 'No search results.'}
          </div>
        ) : (
          displayBlocks.map((block) => {
            const id = `${block.step ?? block.index}-${block.hash ?? block.current_hash}`
            return (
              <BlockRow
                key={id}
                block={block}
                isExpanded={expanded.has(id)}
                onToggle={() => toggleExpand(id)}
              />
            )
          })
        )}
      </div>
    </div>
  )
}

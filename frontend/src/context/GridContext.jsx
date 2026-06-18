import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const GridContext = createContext(null)

const WS_URL = import.meta.env.VITE_GRID_WS_URL || 'ws://localhost:8000/ws/grid'
const API_BASE = import.meta.env.VITE_GRID_API_URL || 'http://localhost:8000'

export function GridProvider({ children }) {
  const [latestPacket, setLatestPacket] = useState(null)
  const [samples, setSamples] = useState([])
  const [ledger, setLedger] = useState([])
  const [chainBroken, setChainBroken] = useState(false)
  const [trustLevel, setTrustLevel] = useState(100)
  const [monitorFrozen, setMonitorFrozen] = useState(false)
  const [showHijackModal, setShowHijackModal] = useState(false)
  const frozenSamplesRef = useRef([])
  const monitorFrozenRef = useRef(false)

  monitorFrozenRef.current = monitorFrozen

  const triggerSimulateHijack = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/simulate-attack`, { method: 'POST' })
    } catch (err) {
      console.error('Failed to trigger hijack simulation:', err)
    }
  }, [])

  // WebSocket stream
  useEffect(() => {
    const ws = new WebSocket(WS_URL)

    ws.onmessage = (event) => {
      const parsed = JSON.parse(event.data)
      const { data, hash, fingerprint, integrity_violation } = parsed

      if (monitorFrozenRef.current) return

      setLatestPacket(parsed)

      const osc = data?.streams?.oscilloscope?.detect ?? {}
      const meta = data?.meta ?? {}
      const stability = data?.streams?.stability ?? {}
      const voltage = data?.streams?.voltage ?? {}
      const current = data?.streams?.current ?? {}
      const freq = data?.streams?.frequency ?? 50

      if (integrity_violation) {
        setChainBroken(true)
        setMonitorFrozen(true)
        monitorFrozenRef.current = true
        setShowHijackModal(true)
        setSamples((prev) => {
          frozenSamplesRef.current = prev
          return prev
        })
      } else {
        const point = {
          step: meta.step,
          Ia: Number(osc.Ia) || Number(current.Ia) || 0,
          Ib: Number(osc.Ib) || Number(current.Ib) || 0,
          Ic: Number(osc.Ic) || Number(current.Ic) || 0,
          Va: Number(voltage.Va) || Number(osc.Va) || 0,
          Vb: Number(voltage.Vb) || Number(osc.Vb) || 0,
          Vc: Number(voltage.Vc) || Number(osc.Vc) || 0,
          frequency: Number(freq) || 50,
        }
        setSamples((prev) => {
          if (monitorFrozenRef.current) return prev
          const next = [...prev, point]
          return next.slice(-150)
        })
      }

      const reward = typeof stability.gii === 'number' ? ((1 - stability.gii) * 10).toFixed(2) : '0.00'

      if (integrity_violation) {
        setLedger((prev) => {
          const entry = {
            step: meta.step,
            timestamp: meta.timestamp,
            hash: hash ?? fingerprint?.current_hash,
            previousHash: fingerprint?.previous_hash,
            merkleRoot: fingerprint?.merkle_root,
            gii: stability.gii,
            reward,
            fingerprint,
            data,
            broken: true,
          }
          return [entry, ...prev].slice(0, 100)
        })
      } else {
        setLedger((prev) => {
          const entry = {
            step: meta.step,
            timestamp: meta.timestamp,
            hash: hash ?? fingerprint?.current_hash,
            previousHash: fingerprint?.previous_hash,
            merkleRoot: fingerprint?.merkle_root,
            gii: stability.gii,
            reward,
            fingerprint,
            data,
            broken: false,
          }
          return [entry, ...prev].slice(0, 100)
        })
      }
    }

    ws.onerror = () => console.error('WebSocket error')
    return () => ws.close()
  }, [])

  // Poll chain validity every second
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE}/chain/validity`)
        const json = await res.json()
        if (json.chain_broken || json.attack_active) {
          setChainBroken(true)
          setTrustLevel(0)
        } else if (!showHijackModal) {
          setChainBroken(false)
          setTrustLevel(100)
        }
      } catch {
        // ignore
      }
    }, 1000)
    return () => clearInterval(interval)
  }, [showHijackModal])

  const dismissHijack = useCallback(() => {
    setShowHijackModal(false)
    setChainBroken(false)
    setMonitorFrozen(false)
    monitorFrozenRef.current = false
  }, [])

  const displaySamples = monitorFrozen && frozenSamplesRef.current.length > 0
    ? frozenSamplesRef.current
    : samples

  const value = useMemo(
    () => ({
      latestPacket,
      samples: displaySamples,
      ledger,
      chainBroken,
      trustLevel,
      monitorFrozen,
      showHijackModal,
      setShowHijackModal,
      dismissHijack,
      triggerSimulateHijack,
    }),
    [
      latestPacket,
      displaySamples,
      ledger,
      chainBroken,
      trustLevel,
      monitorFrozen,
      showHijackModal,
      dismissHijack,
      triggerSimulateHijack,
    ],
  )

  return <GridContext.Provider value={value}>{children}</GridContext.Provider>
}

export function useGridContext() {
  const ctx = useContext(GridContext)
  if (!ctx) throw new Error('useGridContext must be used within GridProvider')
  return ctx
}

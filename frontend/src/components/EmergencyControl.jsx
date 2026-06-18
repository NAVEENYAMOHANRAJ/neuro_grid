import { useState } from 'react'
import { useGridContext } from '../context/GridContext.jsx'

export default function EmergencyControl() {
  const { triggerSimulateHijack } = useGridContext()
  const [open, setOpen] = useState(false)

  const handleSimulateHijack = () => {
    triggerSimulateHijack()
    setOpen(false)
  }

  return (
    <div className="fixed bottom-6 right-6 z-50">
      <div className="relative">
        {open && (
          <div className="absolute bottom-full right-0 mb-2 w-56 rounded-lg border border-slate-700 bg-panel/90 p-3 shadow-xl">
            <p className="text-xs text-slate-300 mb-2">
              Simulate Data Hijack: tamper the backend stream mid-flight to test chain integrity.
            </p>
            <button
              type="button"
              onClick={handleSimulateHijack}
              className="w-full rounded-md border border-alert-orange/70 bg-alert-orange/20 px-3 py-2 text-xs font-medium text-alert-orange hover:bg-alert-orange/30 shadow-orange-alert"
            >
              Simulate Data Hijack
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-2 w-full rounded-md border border-slate-600 px-3 py-1.5 text-[10px] text-slate-400"
            >
              Cancel
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-alert-orange/70 bg-panel/90 shadow-orange-alert transition-all hover:scale-110"
          title="Emergency Control"
        >
          <svg
            className="h-5 w-5 text-alert-orange"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </button>
      </div>
    </div>
  )
}

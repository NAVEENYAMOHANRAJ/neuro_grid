import './App.css'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { GridProvider, useGridContext } from './context/GridContext.jsx'
import { useState } from 'react'
import TrustLedger from './modules/TrustLedger.jsx'
import Overview from './modules/Overview.jsx'
import Analytics from './modules/Analytics.jsx'
import Security from './modules/Security.jsx'
import Market from './modules/Market.jsx'
import SelfHealingView from './modules/SelfHealingView.jsx'
import Sidebar from './components/Sidebar.jsx'
import EmergencyControl from './components/EmergencyControl.jsx'
import HijackModal from './components/HijackModal.jsx'
import TopBar from './components/TopBar.jsx'
import JudgesTour from './components/JudgesTour.jsx'

function AppShell() {
  const { chainBroken } = useGridContext()
  const [showTour, setShowTour] = useState(false)

  return (
    <div
      className={`min-h-screen flex bg-war-bg text-slate-100 transition-colors duration-500 ${
        chainBroken ? 'ring-2 ring-red-500/50' : ''
      } ${chainBroken ? 'glitch-root' : ''}`}
    >
      {/* Ambient glow overlay */}
      <div
        className={`fixed inset-0 pointer-events-none z-30 transition-opacity duration-500 ${
          chainBroken ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: chainBroken
            ? 'radial-gradient(ellipse at center, rgba(239,68,68,0.08) 0%, transparent 70%)'
            : 'none',
        }}
      />

      {/* Glitch scanline overlay when cyber attack */}
      {chainBroken && (
        <div
          className="fixed inset-0 pointer-events-none z-40"
          style={{
            background:
              'repeating-linear-gradient(0deg, rgba(255,0,0,0.025) 0px, rgba(255,0,0,0.025) 1px, transparent 1px, transparent 5px)',
            animation: 'glitch-scan 0.12s steps(1) infinite',
          }}
        />
      )}

      <Sidebar />

      <main className="flex-1 flex flex-col relative">
        <TopBar onStartTour={() => setShowTour(true)} />

        <section className="flex-1 p-6 overflow-y-auto">
          <Routes>
            <Route path="/"          element={<Overview />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/ledger"    element={<TrustLedger />} />
            <Route path="/security"  element={<Security />} />
            <Route path="/market"    element={<Market />} />
            <Route path="/self-healing" element={<SelfHealingView />} />
          </Routes>
        </section>
      </main>

      <EmergencyControl />
      <HijackModal />
      {showTour && <JudgesTour onClose={() => setShowTour(false)} />}
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <GridProvider>
        <AppShell />
      </GridProvider>
    </BrowserRouter>
  )
}

export default App

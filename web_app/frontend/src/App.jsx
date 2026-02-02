import { useState } from 'react'
import WebcamCapture from './WebcamCapture'

function App() {
  const [activeMode, setActiveMode] = useState('JAUNDICE_BODY')

  return (
    <div className="min-h-screen bg-gray-900 text-white font-sans selection:bg-cyan-500 selection:text-white">
      {/* Navbar */}
      <nav className="border-b border-gray-800 bg-gray-900/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
              </div>
              <span className="font-bold text-xl bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-500">
                Medical Assistant
              </span>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

          {/* Sidebar */}
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-gray-800/50 rounded-2xl p-4 border border-gray-700/50">
              <h3 className="text-gray-400 text-xs font-semibold uppercase tracking-wider mb-4">Detection Mode</h3>
              <div className="space-y-2">
                {[
                  { id: 'JAUNDICE_BODY', label: 'Jaundice (Body/Skin)', icon: '🧘' },
                  { id: 'JAUNDICE_EYE', label: 'Jaundice (Eye/Sclera)', icon: '👁️' },
                  { id: 'SKIN_DISEASE', label: 'Skin Disease', icon: '🩺' },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setActiveMode(mode.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all duration-200 ${activeMode === mode.id
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20'
                        : 'hover:bg-gray-700/50 text-gray-300'
                      }`}
                  >
                    <span className="text-xl">{mode.icon}</span>
                    <span className="font-medium">{mode.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-blue-900/10 rounded-2xl p-6 border border-blue-500/10">
              <h4 className="text-blue-400 font-semibold mb-2">Instructions</h4>
              <p className="text-sm text-gray-400 leading-relaxed">
                Positions yourself clearly in the camera frame.
                For <b>Eye mode</b>, bring your eyes closer to the camera.
                For <b>Skin mode</b>, expose the affected area.
              </p>
            </div>
          </div>

          {/* Camera Feed */}
          <div className="lg:col-span-9">
            <WebcamCapture mode={activeMode} />
          </div>
        </div>
      </main>
    </div>
  )
}

export default App

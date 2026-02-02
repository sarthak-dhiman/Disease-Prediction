import { useRef, useState, useEffect, useCallback } from 'react'
import Webcam from 'react-webcam'
import axios from 'axios'
import ResultDisplay from './ResultDisplay'
import { Camera, RefreshCw } from 'lucide-react'

const API_URL = "http://localhost:8000"

const WebcamCapture = ({ mode }) => {
    const webcamRef = useRef(null)
    const [result, setResult] = useState(null)
    const [isProcessing, setIsProcessing] = useState(false)
    const [fps, setFps] = useState(0)

    // Settings
    const CAPTURE_INTERVAL = 500 // ms (2 FPS for inference)

    const captureAndPredict = useCallback(async () => {
        if (isProcessing) return // Skip if busy (backpressure)
        if (!webcamRef.current) return

        const imageSrc = webcamRef.current.getScreenshot()
        if (!imageSrc) return

        setIsProcessing(true)
        const startTime = Date.now()

        try {
            // 1. Send to Backend
            const response = await axios.post(`${API_URL}/predict`, {
                image: imageSrc,
                mode: mode
            })

            const { task_id } = response.data

            // 2. Poll for Result
            // Implement a simple poll mechanism (max 5 attempts)
            let pollAttempts = 0
            const pollInterval = setInterval(async () => {
                pollAttempts++
                try {
                    const res = await axios.get(`${API_URL}/result/${task_id}`)
                    if (res.data.state === 'SUCCESS') {
                        setResult(res.data.result)
                        clearInterval(pollInterval)
                        setIsProcessing(false) // Ready for next

                        // FPS Calc
                        const duration = Date.now() - startTime
                        setFps(Math.round(1000 / duration))
                    } else if (res.data.state === 'FAILURE' || pollAttempts > 10) {
                        clearInterval(pollInterval)
                        setIsProcessing(false)
                    }
                } catch (e) {
                    clearInterval(pollInterval)
                    setIsProcessing(false)
                }
            }, 200) // Poll every 200ms

        } catch (error) {
            console.error("Prediction Error:", error)
            setIsProcessing(false)
        }
    }, [mode, isProcessing])

    // Auto-capture loop
    useEffect(() => {
        const interval = setInterval(() => {
            captureAndPredict()
        }, CAPTURE_INTERVAL)
        return () => clearInterval(interval)
    }, [captureAndPredict])

    return (
        <div className="relative rounded-3xl overflow-hidden shadow-2xl bg-black aspect-video border-2 border-gray-800 group">
            {/* Video Feed */}
            <Webcam
                audio={false}
                ref={webcamRef}
                screenshotFormat="image/jpeg"
                videoConstraints={{
                    width: 1280,
                    height: 720,
                    facingMode: "user"
                }}
                className="w-full h-full object-cover"
            />

            {/* Overlay UI */}
            <div className="absolute inset-0 pointer-events-none">
                {/* Result Overlay */}
                <ResultDisplay result={result} mode={mode} />

                {/* HUD Info */}
                <div className="absolute top-4 right-4 flex gap-3">
                    <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full flex items-center gap-2 border border-white/10">
                        <Camera className="w-4 h-4 text-green-400" />
                        <span className="text-xs font-mono text-green-400">LIVE</span>
                    </div>
                    <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full flex items-center gap-2 border border-white/10">
                        <RefreshCw className={`w-4 h-4 text-cyan-400 ${isProcessing ? 'animate-spin' : ''}`} />
                        <span className="text-xs font-mono text-cyan-400">{isProcessing ? 'PROCESSING' : 'IDLE'}</span>
                    </div>
                </div>

                {/* Mode Indicator */}
                <div className="absolute bottom-6 left-6">
                    <h2 className="text-2xl font-bold text-white drop-shadow-lg">{mode.replace('_', ' ')}</h2>
                    {result && (
                        <div className="mt-2 bg-black/70 backdrop-blur-md rounded-xl p-3 border border-white/10 max-w-sm">
                            <p className="text-gray-300 text-sm">Latest Result:</p>
                            <p className={`text-lg font-bold ${(result.label || '').includes('Jaundice') || (result.label || '').includes('Disease')
                                    ? 'text-red-400' : 'text-green-400'
                                }`}>
                                {result.label || 'Analyzing...'}
                                <span className="ml-2 text-sm opacity-75">
                                    {result.confidence ? `${(result.confidence * 100).toFixed(1)}%` : ''}
                                </span>
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

export default WebcamCapture

const ResultDisplay = ({ result, mode }) => {
    if (!result) return null;

    // Safety check for array existence
    const eyes = result.eyes || [];
    const bbox = result.bbox;

    // Scale coordinates if necessary (Assuming frontend 1280x720 matches backend input logic)
    // The backend receives the image AS IS from webcamRef screenshot.
    // If webcam sends 1280x720, backend processes 1280x720 (or resizes internally but returns coords relative to input).
    // So coords should match. 
    // BUT we are displaying on a responsive div "w-full h-full".
    // We need to ensure the bbox is proportional.
    // For simplicity, we assume the backend returns relative coords (0-1) OR we rely on fixed aspect ratio.
    // Let's assume Pixel Coords for now and rely on aspect-video container.

    // Helper to draw box style
    const Box = ({ x1, y1, x2, y2, label, color, conf }) => {
        const width = x2 - x1;
        const height = y2 - y1;

        // Convert to % for responsive overlay
        // Assuming 640x480 nominal capture or adjust logic
        // Actually, webcam capture via .getScreenshot() uses standard config 1280x720.
        // Let's assume 1280x720 base.
        const W = 1280;
        const H = 720;

        return (
            <div
                className={`absolute border-2 ${color} rounded-lg flex flex-col items-start`}
                style={{
                    left: `${(x1 / W) * 100}%`,
                    top: `${(y1 / H) * 100}%`,
                    width: `${(width / W) * 100}%`,
                    height: `${(height / H) * 100}%`,
                }}
            >
                <div className={`-mt-6 px-2 py-0.5 text-xs font-bold text-black ${color.replace('border', 'bg')} rounded`}>
                    {label} {conf && `(${Math.round(conf * 100)}%)`}
                </div>
            </div>
        );
    };

    return (
        <>
            {/* Single BBox (Body/Skin) */}
            {bbox && (
                <Box
                    x1={bbox[0]} y1={bbox[1]} x2={bbox[2]} y2={bbox[3]}
                    label={result.label}
                    conf={result.confidence}
                    color={(result.label || '').includes('Jaundice') ? 'border-red-500' : 'border-green-500'}
                />
            )}

            {/* Multiple Eyes */}
            {eyes.map((eye, idx) => (
                <Box
                    key={idx}
                    x1={eye.bbox[0]} y1={eye.bbox[1]} x2={eye.bbox[2]} y2={eye.bbox[3]}
                    label={eye.label}
                    conf={eye.confidence}
                    color={(eye.label || '').includes('Jaundice') ? 'border-red-500' : 'border-green-500'}
                />
            ))}
        </>
    );
};

export default ResultDisplay;

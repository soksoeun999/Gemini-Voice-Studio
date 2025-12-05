
import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Play, Pause, Download, Volume2, Loader2, FileText, ChevronUp, ChevronDown } from 'lucide-react';
import { decodeAudioData, resampleAudio, audioBufferToInt16, createWavBlob } from '../utils/audioUtils';

interface AudioPlayerProps {
  src: string;
  onEnded?: () => void;
  title?: string;
  transcript?: string;
}

type DownloadQuality = 'Standard' | 'High';

const AudioPlayer: React.FC<AudioPlayerProps> = ({ src, onEnded, title, transcript }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  
  const [downloadQuality, setDownloadQuality] = useState<DownloadQuality>('Standard');
  const [isDownloading, setIsDownloading] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    // Reset state when src changes
    setIsPlaying(false);
    setProgress(0);
    setDuration(0);
    setIsDownloading(false);
    if(audioRef.current) {
        audioRef.current.load();
    }
  }, [src]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleTimeUpdate = () => {
    if (!audioRef.current) return;
    const current = audioRef.current.currentTime;
    const total = audioRef.current.duration;
    if (total > 0) {
      setProgress((current / total) * 100);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setProgress(100);
    if (onEnded) onEnded();
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      if (downloadQuality === 'Standard') {
        // Direct download for Standard quality (original blob)
        const link = document.createElement('a');
        link.href = src;
        link.download = `speech-${Date.now()}.wav`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        // High quality: Process audio
        const response = await fetch(src);
        const arrayBuffer = await response.arrayBuffer();
        
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));

        // Resample to 44.1kHz
        const targetSampleRate = 44100;
        const resampledBuffer = await resampleAudio(audioBuffer, targetSampleRate);

        // Encode back to WAV
        const processedPcm = audioBufferToInt16(resampledBuffer);
        const wavBlob = createWavBlob(processedPcm, targetSampleRate, resampledBuffer.numberOfChannels);

        // Download
        const url = URL.createObjectURL(wavBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `speech-hq-${Date.now()}.wav`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      console.error("Download failed:", e);
      alert("Failed to process download.");
    } finally {
      setIsDownloading(false);
    }
  };

  // Calculate highlighted word index based on progress
  const transcriptWords = useMemo(() => transcript ? transcript.split(' ') : [], [transcript]);
  const activeWordIndex = useMemo(() => {
     if (!transcriptWords.length) return -1;
     // Simple linear interpolation
     // For more accuracy, one would need word-level timestamps from the API, which isn't standard yet for this model.
     const index = Math.floor((progress / 100) * transcriptWords.length);
     return Math.min(index, transcriptWords.length - 1);
  }, [progress, transcriptWords]);

  return (
    <div className="w-full bg-zinc-900 rounded-xl border border-zinc-800 p-4 shadow-lg transition-all duration-300">
      <audio
        ref={audioRef}
        src={src}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        className="hidden"
      />
      
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
        <div className="flex items-center gap-3 w-full sm:w-auto overflow-hidden">
            <div className="p-2 bg-indigo-500/20 rounded-full text-indigo-400 flex-shrink-0">
                <Volume2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white truncate">Generated Audio</h3>
                {title && <p className="text-xs text-zinc-500 truncate">{title}</p>}
            </div>
        </div>
        
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            {transcript && (
              <button
                onClick={() => setShowTranscript(!showTranscript)}
                className={`p-2 rounded-lg transition-colors text-xs font-medium flex items-center gap-1.5 h-9
                  ${showTranscript ? 'bg-indigo-500/20 text-indigo-300' : 'bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700'}`}
                title="Toggle Transcript"
              >
                <FileText className="w-4 h-4" />
                <span className="hidden sm:inline">Transcript</span>
                {showTranscript ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}

            <div className="h-4 w-[1px] bg-zinc-700 mx-1 hidden sm:block"></div>

            <div className="flex items-center gap-2">
                <select 
                  value={downloadQuality}
                  onChange={(e) => setDownloadQuality(e.target.value as DownloadQuality)}
                  className="bg-zinc-800 border-zinc-700 text-zinc-300 text-xs rounded-lg focus:ring-indigo-500 focus:border-indigo-500 p-1.5 h-9 max-w-[100px] sm:max-w-none"
                  disabled={isDownloading}
                >
                  <option value="Standard">Standard</option>
                  <option value="High">High</option>
                </select>

                <button
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-full transition-colors text-zinc-400 hover:text-white disabled:opacity-50 h-9 w-9 flex items-center justify-center flex-shrink-0"
                  title="Download Audio"
                >
                  {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                </button>
            </div>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-4 mb-2">
        <button
          onClick={togglePlay}
          className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center rounded-full bg-indigo-600 hover:bg-indigo-500 text-white transition-all shadow-lg hover:shadow-indigo-500/25 active:scale-95"
        >
          {isPlaying ? <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" /> : <Play className="w-4 h-4 sm:w-5 sm:h-5 ml-1 fill-current" />}
        </button>

        <div className="flex-1 space-y-1">
            <div className="relative h-2 bg-zinc-800 rounded-full overflow-hidden cursor-pointer group"
                onClick={(e) => {
                    if(!audioRef.current) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = e.clientX - rect.left;
                    const percent = x / rect.width;
                    audioRef.current.currentTime = percent * audioRef.current.duration;
                }}
            >
                <div 
                    className="absolute top-0 left-0 h-full bg-indigo-500 transition-all duration-100 ease-linear group-hover:bg-indigo-400"
                    style={{ width: `${progress}%` }}
                />
            </div>
            <div className="flex justify-between text-xs text-zinc-500 font-medium">
                <span>{formatTime(audioRef.current?.currentTime || 0)}</span>
                <span>{formatTime(duration)}</span>
            </div>
        </div>
      </div>

      {/* Transcript Area */}
      {showTranscript && transcript && (
        <div className="mt-4 p-4 bg-zinc-950/50 rounded-lg border border-zinc-800 animate-in fade-in slide-in-from-top-2">
           <h4 className="text-xs font-semibold text-zinc-400 mb-2 uppercase tracking-wider">Live Transcript</h4>
           <div className="text-sm leading-relaxed max-h-40 overflow-y-auto custom-scrollbar pr-2">
             {transcriptWords.map((word, i) => (
               <span 
                 key={i} 
                 className={`inline-block mr-1 transition-colors duration-200 ${
                   i === activeWordIndex 
                    ? 'text-indigo-400 font-medium scale-105 transform' 
                    : i < activeWordIndex 
                      ? 'text-zinc-500' 
                      : 'text-zinc-300'
                 }`}
               >
                 {word}
               </span>
             ))}
           </div>
        </div>
      )}
    </div>
  );
};

export default AudioPlayer;

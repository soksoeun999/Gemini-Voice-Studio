import React, { useState, useRef, useEffect } from 'react';
import { Upload, Sparkles, Languages, FileText, AlertCircle, Loader2, Gauge, Wand2, Sliders, ChevronDown, ChevronUp, Mic, Trash2, History, Music, MicOff, Copy, Check, FileAudio, Download, Volume2, X } from 'lucide-react';
import { VoicePersona, GeneratedAudio, SpeechSpeed, AudioEffect, SUPPORTED_LANGUAGES, InputLanguage } from './types';
import PersonaCard from './components/PersonaCard';
import AudioPlayer from './components/AudioPlayer';
import { generateSpeech, transcribeMedia } from './services/geminiService';

// Translation Mappings
const PERSONA_LABELS: Record<VoicePersona, string> = {
  [VoicePersona.Man]: 'Man',
  [VoicePersona.Woman]: 'Woman',
  [VoicePersona.YoungMan]: 'Young Man',
  [VoicePersona.YoungWoman]: 'Young Woman',
  [VoicePersona.OldMan]: 'Old Man',
  [VoicePersona.OldWoman]: 'Old Woman',
  [VoicePersona.Boy]: 'Boy',
  [VoicePersona.Girl]: 'Girl',
  [VoicePersona.Storyteller]: 'Storyteller',
  [VoicePersona.NewsAnchor]: 'News Anchor',
};

const PERSONA_DESCRIPTIONS: Record<VoicePersona, string> = {
  [VoicePersona.Man]: 'Deep, strong, authoritative voice',
  [VoicePersona.Woman]: 'Clear, feminine, versatile tone',
  [VoicePersona.YoungMan]: 'Youthful, energetic, friendly',
  [VoicePersona.YoungWoman]: 'Bright, clear, modern tone',
  [VoicePersona.OldMan]: 'Gravelly, deep, experienced',
  [VoicePersona.OldWoman]: 'Soft, textured, grandmotherly',
  [VoicePersona.Boy]: 'High-pitched, energetic, playful',
  [VoicePersona.Girl]: 'Sweet, light, youthful tone',
  [VoicePersona.Storyteller]: 'Engaging, dynamic, narrative style',
  [VoicePersona.NewsAnchor]: 'Professional, clear, articulate',
};

const LANGUAGE_CODES: Record<string, string> = {
  "Khmer": "km-KH",
  "English": "en-US",
  "French": "fr-FR",
  "Spanish": "es-ES",
  "Chinese": "zh-CN",
  "Japanese": "ja-JP",
  "Korean": "ko-KR",
  "Thai": "th-TH",
  "Vietnamese": "vi-VN",
  "German": "de-DE",
  "Russian": "ru-RU",
  "Hindi": "hi-IN",
  "Indonesian": "id-ID"
};

type AppMode = 'TTS' | 'STT';

const App: React.FC = () => {
  const [appMode, setAppMode] = useState<AppMode>('TTS');
  const [text, setText] = useState('');
  
  // TTS State
  const [persona, setPersona] = useState<VoicePersona>(VoicePersona.Storyteller);
  const [speed, setSpeed] = useState<SpeechSpeed>(SpeechSpeed.Normal);
  const [effect, setEffect] = useState<AudioEffect>(AudioEffect.None);
  const [inputLanguage, setInputLanguage] = useState<InputLanguage>('Auto-detect');
  const [pitch, setPitch] = useState(0);
  const [speechVolume, setSpeechVolume] = useState(1.0);
  const [bgMusicFile, setBgMusicFile] = useState<File | null>(null);
  const [bgMusicVolume, setBgMusicVolume] = useState(0.2);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  
  // STT State
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [isCopied, setIsCopied] = useState(false);
  const [transcriptionProgress, setTranscriptionProgress] = useState(0);
  const recognitionRef = useRef<any>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const transcriptionDisplayRef = useRef<HTMLDivElement>(null);

  // Shared State
  const [generatedItems, setGeneratedItems] = useState<GeneratedAudio[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [uploadFileName, setUploadFileName] = useState<string | null>(null);
  const [lastUploadedFile, setLastUploadedFile] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const bgMusicInputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll logic
  useEffect(() => {
    if (isListening && transcriptionDisplayRef.current) {
        // Smooth scroll to bottom
        transcriptionDisplayRef.current.scrollTo({
            top: transcriptionDisplayRef.current.scrollHeight,
            behavior: 'smooth'
        });
    } else if (textareaRef.current) {
        textareaRef.current.scrollTo({
            top: textareaRef.current.scrollHeight,
            behavior: 'smooth'
        });
    }
  }, [text, interimText, isListening, isTranscribing]);

  const toggleListening = () => {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsListening(false);
      setInterimText('');
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    
    // Determine language: Use mapped code, or navigator language, or fallback to Khmer
    let langCode = 'km-KH';
    if (inputLanguage !== 'Auto-detect') {
        langCode = LANGUAGE_CODES[inputLanguage] || 'en-US';
    } else if (navigator.language) {
        // If Auto-detect, try to use the browser's language
        langCode = navigator.language;
    }
    
    recognition.lang = langCode;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText('');
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      setIsListening(false);
      setInterimText('');
      if (event.error === 'not-allowed') {
         setError("Microphone permission denied. Please allow access.");
      }
    };

    recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }

      setInterimText(interim);

      if (final) {
        setText(prev => {
           // Heuristic: Add space if previous char isn't space and language is space-separated
           const isNoSpaceLang = ['Khmer', 'Thai', 'Chinese', 'Japanese'].includes(inputLanguage) || inputLanguage === 'Auto-detect'; 
           const separator = (prev.length > 0 && !prev.endsWith(' ') && !prev.endsWith('\n') && !isNoSpaceLang) ? ' ' : '';
           return prev + separator + final;
        });
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleExportText = () => {
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `transcription-${new Date().toISOString().slice(0,10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Helper to read file as ArrayBuffer
  const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> => {
      return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as ArrayBuffer);
          reader.onerror = reject;
          reader.readAsArrayBuffer(file);
      });
  };

  const handleGenerate = async () => {
    if (!text.trim()) {
        setError("Please enter some text to generate speech.");
        return;
    }
    setError(null);
    setIsGenerating(true);
    setGenerationProgress(0);

    // Simulate progress
    const progressInterval = setInterval(() => {
        setGenerationProgress(prev => {
            if (prev >= 92) return 92; // Stall at 92% until done
            // Random increment between 2 and 8
            return prev + Math.floor(Math.random() * 6) + 2;
        });
    }, 400);

    try {
        let bgMusicArrayBuffer: ArrayBuffer | null = null;
        if (bgMusicFile) {
            bgMusicArrayBuffer = await readFileAsArrayBuffer(bgMusicFile);
        }

        const { blob, duration } = await generateSpeech(
            text, 
            inputLanguage, 
            persona, 
            speed, 
            effect, 
            pitch,
            speechVolume,
            bgMusicArrayBuffer,
            bgMusicVolume
        );
        
        const url = URL.createObjectURL(blob);
        
        const newItem: GeneratedAudio = {
            id: Date.now().toString(),
            url,
            persona,
            speed,
            effect,
            pitch,
            volume: speechVolume,
            textSnippet: text.slice(0, 50) + (text.length > 50 ? '...' : ''),
            fullText: text,
            createdAt: Date.now(),
            duration
        };
        
        setGeneratedItems(prev => [newItem, ...prev]);
        setGenerationProgress(100);
    } catch (err: any) {
        console.error("Generation error:", err);
        let errorMessage = "Failed to generate speech. Please try again.";

        if (err.message) {
            const msg = err.message.toLowerCase();
            if (msg.includes('api key')) {
                errorMessage = "API Key is missing or invalid. Please select a valid key.";
            } else if (msg.includes('429') || msg.includes('quota')) {
                errorMessage = "API quota exceeded. Please wait a moment and try again.";
            } else if (msg.includes('500') || msg.includes('internal')) {
                errorMessage = "Google AI service is temporarily unavailable. Please try again later.";
            } else if (msg.includes('safety') || msg.includes('harmful') || msg.includes('blocked')) {
                errorMessage = "Content blocked by safety filters. Please refine your text.";
            } else if (msg.includes('network') || msg.includes('failed to fetch')) {
                errorMessage = "Network connection failed. Please check your internet.";
            } else {
                errorMessage = err.message;
            }
        }
        
        setError(errorMessage);
    } finally {
        clearInterval(progressInterval);
        // Small delay to allow user to see 100%
        setTimeout(() => {
            setIsGenerating(false);
            setGenerationProgress(0);
        }, 500);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // Check if it's media for transcription
      if (file.type.startsWith('audio/') || file.type.startsWith('video/')) {
          setAppMode('STT'); // Switch to STT mode
          setIsTranscribing(true);
          setUploadFileName(file.name);
          setLastUploadedFile(file.name);
          setError(null);
          setTranscriptionProgress(0);

          const reader = new FileReader();

          // Monitor file reading progress (approx 30% of total visual progress)
          reader.onprogress = (data) => {
              if (data.lengthComputable) {
                  const readPercentage = (data.loaded / data.total) * 100;
                  setTranscriptionProgress(Math.min(30, Math.round(readPercentage * 0.3)));
              }
          };

          reader.onload = async (event) => {
              // Processing simulation for the remaining 70%
              // Speed varies by file size approx
              const processingInterval = setInterval(() => {
                  setTranscriptionProgress(prev => {
                      if (prev >= 95) return 95; // Stall at 95 until done
                      return prev + (Math.random() * 1.5);
                  });
              }, 200);

              try {
                  const base64String = (event.target?.result as string).split(',')[1];
                  const transcription = await transcribeMedia({
                      data: base64String,
                      mimeType: file.type
                  }, inputLanguage); // Pass the selected language
                  
                  setText(prev => (prev ? prev + '\n\n' : '') + transcription);
                  setTranscriptionProgress(100);
              } catch (err: any) {
                  setError("Failed to transcribe media: " + err.message);
                  setTranscriptionProgress(0);
              } finally {
                  clearInterval(processingInterval);
                  setIsTranscribing(false);
                  setUploadFileName(null);
                  e.target.value = ''; // Reset input
                  // Clear progress bar after a moment
                  setTimeout(() => setTranscriptionProgress(0), 1000);
              }
          };
          
          reader.onerror = () => {
              setError("Failed to read file.");
              setIsTranscribing(false);
              setTranscriptionProgress(0);
          }

          reader.readAsDataURL(file);

      } else if (file.type === 'text/plain') {
          // Text file
          const reader = new FileReader();
          reader.onload = (event) => {
              setText(event.target?.result as string);
          };
          reader.readAsText(file);
          e.target.value = ''; // Reset input
      } else {
          setError("Unsupported file type. Please upload audio, video, or text files.");
          e.target.value = ''; // Reset input
      }
  };

  const handleBgMusicUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file && file.type.startsWith('audio/')) {
          setBgMusicFile(file);
      } else if (file) {
          setError("Please upload a valid audio file for background music.");
      }
      e.target.value = ''; // Reset
  };

  // Helper to check for Khmer characters to apply font
  const isKhmer = (s: string) => /[\u1780-\u17FF]/.test(s);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 font-sans selection:bg-indigo-500/30">
        {/* Header */}
        <header className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-md sticky top-0 z-30">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="bg-indigo-600 p-2 rounded-lg">
                        <Sparkles className="w-5 h-5 text-white" />
                    </div>
                    <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-zinc-400">
                        Gemini Voice Studio
                    </h1>
                </div>
            </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
                
                {/* Left Column: Controls */}
                <div className={`space-y-6 ${appMode === 'TTS' ? 'lg:col-span-7' : 'lg:col-span-8 lg:col-start-3'}`}>
                    
                    {/* Mode Switcher */}
                    <div className="bg-zinc-900 p-1 rounded-xl border border-zinc-800 flex">
                        <button
                            onClick={() => setAppMode('TTS')}
                            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                                appMode === 'TTS' 
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' 
                                : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                            }`}
                        >
                            <Sparkles className="w-4 h-4" />
                            Text to Speech
                        </button>
                        <button
                            onClick={() => setAppMode('STT')}
                            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                                appMode === 'STT' 
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' 
                                : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                            }`}
                        >
                            <Mic className="w-4 h-4" />
                            Voice to Text
                        </button>
                    </div>

                    {/* Input Section */}
                    <div className="bg-zinc-900/50 rounded-2xl border border-zinc-800 p-4 sm:p-6 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-0">
                            <label className="text-sm font-medium text-zinc-400 flex items-center gap-2">
                                <FileText className="w-4 h-4" />
                                {appMode === 'TTS' ? 'Script / Text' : 'Transcription Output'}
                                {appMode === 'STT' && lastUploadedFile && (
                                    <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 max-w-[150px] truncate">
                                        File: {lastUploadedFile}
                                    </span>
                                )}
                            </label>
                            <div className="flex items-center gap-2 self-end sm:self-auto w-full sm:w-auto justify-end">
                                {appMode === 'TTS' && (
                                    <>
                                        <input 
                                            type="file" 
                                            ref={fileInputRef}
                                            className="hidden"
                                            accept="text/plain,audio/*,video/*"
                                            onChange={handleFileUpload}
                                        />
                                        <button 
                                            onClick={() => fileInputRef.current?.click()}
                                            className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors whitespace-nowrap"
                                            disabled={isTranscribing}
                                        >
                                            {isTranscribing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                                            {isTranscribing ? 'Transcribing...' : 'Import File'}
                                        </button>
                                    </>
                                )}
                                <div className="relative flex-shrink-0">
                                    <select 
                                        value={inputLanguage}
                                        onChange={(e) => setInputLanguage(e.target.value as InputLanguage)}
                                        className="appearance-none bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs py-1.5 pl-3 pr-8 rounded-lg cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500 border-none w-full sm:w-auto"
                                    >
                                        {SUPPORTED_LANGUAGES.map(lang => (
                                            <option key={lang} value={lang}>{lang}</option>
                                        ))}
                                    </select>
                                    <Languages className="w-3 h-3 text-zinc-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                </div>
                            </div>
                        </div>
                        
                        <div className="relative group">
                            {isListening ? (
                                <div 
                                    ref={transcriptionDisplayRef}
                                    className={`w-full h-40 sm:h-48 bg-zinc-950 border rounded-xl p-4 text-lg text-zinc-300 transition-all overflow-y-auto whitespace-pre-wrap leading-relaxed custom-scrollbar ${isKhmer(text + interimText) ? 'khmer-text' : ''} ${isListening ? 'border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.1)]' : 'border-zinc-800'}`}
                                >
                                    <span>{text}</span>
                                    {interimText && (
                                        <span className="text-indigo-400 italic ml-1 animate-pulse">{interimText}</span>
                                    )}
                                    {isListening && (
                                         <span className="inline-block w-1.5 h-5 bg-red-500 ml-1 align-middle animate-pulse"/>
                                    )}
                                </div>
                            ) : (
                                <textarea
                                    ref={textareaRef}
                                    value={text}
                                    onChange={(e) => setText(e.target.value)}
                                    placeholder={appMode === 'TTS' ? "Enter text to convert to speech..." : "Transcription will appear here..."}
                                    className={`w-full h-40 sm:h-48 bg-zinc-950 border-zinc-800 rounded-xl p-4 text-lg text-zinc-300 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all resize-none placeholder:text-zinc-600 placeholder:text-sm custom-scrollbar ${isKhmer(text) ? 'khmer-text' : ''}`}
                                />
                            )}
                            
                            {/* Visual Indicator for listening status */}
                            {isListening && (
                                <div className="absolute top-4 right-4 flex items-center gap-2 px-2 py-1 bg-zinc-900/80 border border-red-500/30 rounded-md backdrop-blur-sm pointer-events-none">
                                    <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                    <span className="text-[10px] font-medium text-red-400 uppercase tracking-wider">Live Recording</span>
                                </div>
                            )}

                            <div className="absolute top-3 right-3 flex gap-2">
                                {text && !isListening && (
                                    <>
                                        <button 
                                            onClick={handleExportText}
                                            className="p-1.5 text-zinc-500 hover:text-indigo-400 bg-zinc-900/80 rounded-md transition-colors"
                                            title="Export Text"
                                        >
                                            <Download className="w-4 h-4" />
                                        </button>
                                        <button 
                                            onClick={handleCopyText}
                                            className="p-1.5 text-zinc-500 hover:text-indigo-400 bg-zinc-900/80 rounded-md transition-colors"
                                            title="Copy Text"
                                        >
                                            {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                        </button>
                                        <button 
                                            onClick={() => { setText(''); setLastUploadedFile(null); }}
                                            className="p-1.5 text-zinc-500 hover:text-red-400 bg-zinc-900/80 rounded-md transition-colors"
                                            title="Clear Text"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* STT Controls */}
                        {appMode === 'STT' && (
                            <div className="pt-2 animate-in fade-in slide-in-from-top-2 space-y-3">
                                <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-2 pl-1">
                                    Generate Text
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        onClick={toggleListening}
                                        disabled={isTranscribing || isGenerating}
                                        className={`w-full py-3 sm:py-4 rounded-xl font-bold text-base sm:text-lg transition-all duration-300 flex items-center justify-center gap-3 relative overflow-hidden ${
                                            isListening 
                                            ? 'bg-red-500/10 text-red-400 border border-red-500/50 hover:bg-red-500/20' 
                                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed'
                                        }`}
                                    >
                                        {isListening ? (
                                            <>
                                                <div className="relative">
                                                    <span className="absolute -inset-1 rounded-full bg-red-500 opacity-75 animate-ping"></span>
                                                    <MicOff className="w-6 h-6 relative z-10" />
                                                </div>
                                                <span>Stop Recording</span>
                                            </>
                                        ) : (
                                            <>
                                                <Mic className="w-6 h-6" />
                                                <span>Start Recording</span>
                                            </>
                                        )}
                                    </button>
                                    
                                    <button
                                        onClick={() => mediaInputRef.current?.click()}
                                        disabled={isListening || isTranscribing || isGenerating}
                                        className={`w-full py-3 sm:py-4 rounded-xl font-bold text-base sm:text-lg transition-all duration-300 flex items-center justify-center gap-3 relative overflow-hidden ${
                                            isTranscribing
                                            ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/50'
                                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed'
                                        }`}
                                    >
                                        {isTranscribing ? (
                                            <>
                                                <Loader2 className="w-6 h-6 animate-spin" />
                                                <span className="truncate max-w-[200px] text-sm">
                                                    {uploadFileName ? `Transcribing...` : 'Transcribing...'}
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <FileAudio className="w-6 h-6" />
                                                <span>Upload Audio File</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                                
                                {isTranscribing && (
                                    <div className="mt-2 space-y-1 animate-in fade-in slide-in-from-top-1">
                                        <div className="flex justify-between text-xs text-zinc-400">
                                            <span>
                                                {transcriptionProgress < 30 ? "Reading File..." : "Processing Audio..."}
                                            </span>
                                            <span>{Math.round(transcriptionProgress)}%</span>
                                        </div>
                                        <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                                            <div 
                                                className="h-full bg-indigo-500 transition-all duration-300 ease-out rounded-full"
                                                style={{ width: `${transcriptionProgress}%` }}
                                            />
                                        </div>
                                    </div>
                                )}
                                
                                <input 
                                    type="file" 
                                    ref={mediaInputRef}
                                    className="hidden"
                                    accept="audio/*,video/*"
                                    onChange={handleFileUpload}
                                />
                            </div>
                        )}
                    </div>

                    {/* Persona Selector (Visible only in TTS mode) */}
                    {appMode === 'TTS' && (
                        <div className="bg-zinc-900/50 rounded-2xl border border-zinc-800 p-4 sm:p-6 space-y-4 animate-in fade-in">
                            <div className="flex items-center gap-2 mb-2">
                                <Mic className="w-4 h-4 text-indigo-400" />
                                <h2 className="text-sm font-semibold text-zinc-300">Voice Persona</h2>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                                {(Object.values(VoicePersona) as VoicePersona[]).map((p) => (
                                    <PersonaCard 
                                        key={p}
                                        persona={p}
                                        label={PERSONA_LABELS[p]}
                                        description={PERSONA_DESCRIPTIONS[p]}
                                        isSelected={persona === p}
                                        onClick={setPersona}
                                    />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Settings & Generate (Visible only in TTS mode) */}
                    {appMode === 'TTS' && (
                        <div className="bg-zinc-900/50 rounded-2xl border border-zinc-800 p-4 sm:p-6 space-y-6 animate-in fade-in">
                            <button 
                                onClick={() => setShowSettings(!showSettings)}
                                className="flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-zinc-200 transition-colors w-full"
                            >
                                <Sliders className="w-4 h-4" />
                                <span>Audio Settings & Effects</span>
                                {showSettings ? <ChevronUp className="w-4 h-4 ml-auto" /> : <ChevronDown className="w-4 h-4 ml-auto" />}
                            </button>

                            {showSettings && (
                                <div className="space-y-6 animate-in slide-in-from-top-2 fade-in duration-200">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        {/* Speed & Effect */}
                                        <div className="space-y-3">
                                            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-2">
                                                <Gauge className="w-3 h-3" /> Speed
                                            </label>
                                            <div className="flex gap-2">
                                                {Object.values(SpeechSpeed).map((s) => (
                                                    <button
                                                        key={s}
                                                        onClick={() => setSpeed(s)}
                                                        className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                                                            speed === s 
                                                            ? 'bg-indigo-500/10 border-indigo-500 text-indigo-400' 
                                                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                                                        }`}
                                                    >
                                                        {s}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-2">
                                                <Wand2 className="w-3 h-3" /> Effect
                                            </label>
                                            <select 
                                                value={effect} 
                                                onChange={(e) => setEffect(e.target.value as AudioEffect)}
                                                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg py-2 px-3 text-xs text-zinc-300 focus:outline-none focus:border-indigo-500"
                                            >
                                                {Object.values(AudioEffect).map((eff) => (
                                                    <option key={eff} value={eff}>{eff}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    
                                    <div className="h-px bg-zinc-800/50" />

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                         {/* Mixing Controls */}
                                        <div className="space-y-3">
                                            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-2">
                                                <Volume2 className="w-3 h-3" /> Mixing
                                            </label>
                                            
                                            <div className="space-y-4">
                                                <div className="flex flex-col gap-1.5">
                                                    <div className="flex justify-between text-xs text-zinc-400">
                                                        <span>Voice Volume</span>
                                                        <span>{Math.round(speechVolume * 100)}%</span>
                                                    </div>
                                                    <input 
                                                        type="range" 
                                                        min="0" 
                                                        max="2" 
                                                        step="0.1" 
                                                        value={speechVolume}
                                                        onChange={(e) => setSpeechVolume(Number(e.target.value))}
                                                        className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                                    />
                                                </div>

                                                <div className="flex flex-col gap-1.5">
                                                    <div className="flex justify-between text-xs text-zinc-400">
                                                        <span>Music Volume</span>
                                                        <span>{Math.round(bgMusicVolume * 100)}%</span>
                                                    </div>
                                                    <input 
                                                        type="range" 
                                                        min="0" 
                                                        max="1" 
                                                        step="0.05" 
                                                        value={bgMusicVolume}
                                                        onChange={(e) => setBgMusicVolume(Number(e.target.value))}
                                                        className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Pitch & Music Upload */}
                                        <div className="space-y-4">
                                            <div className="space-y-3">
                                                <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-2">
                                                    Pitch Adjustment
                                                </label>
                                                <div className="flex items-center gap-3">
                                                    <input 
                                                        type="range" 
                                                        min="-12" 
                                                        max="12" 
                                                        step="1" 
                                                        value={pitch}
                                                        onChange={(e) => setPitch(Number(e.target.value))}
                                                        className="flex-1 h-2 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                                    />
                                                    <span className="text-xs font-mono text-zinc-400 w-8 text-right">
                                                        {pitch > 0 ? `+${pitch}` : pitch}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-2">
                                                    <Music className="w-3 h-3" /> Background Music
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => bgMusicInputRef.current?.click()}
                                                        className="flex-1 text-xs bg-zinc-950 border border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-2"
                                                    >
                                                        <Upload className="w-3 h-3" />
                                                        {bgMusicFile ? 'Change Track' : 'Upload Track'}
                                                    </button>
                                                    {bgMusicFile && (
                                                        <button 
                                                            onClick={() => setBgMusicFile(null)}
                                                            className="p-2 bg-zinc-900 hover:bg-red-500/10 hover:text-red-400 border border-zinc-800 rounded-lg text-zinc-500 transition-colors"
                                                            title="Remove Music"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    )}
                                                </div>
                                                <input 
                                                    type="file" 
                                                    ref={bgMusicInputRef}
                                                    className="hidden"
                                                    accept="audio/*"
                                                    onChange={handleBgMusicUpload}
                                                />
                                                {bgMusicFile && (
                                                    <p className="text-[10px] text-indigo-400 truncate flex items-center gap-1">
                                                        <Music className="w-2.5 h-2.5" />
                                                        {bgMusicFile.name}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <button 
                                onClick={handleGenerate}
                                disabled={isGenerating || !text.trim() || isListening || isTranscribing}
                                className="w-full py-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:from-zinc-800 disabled:to-zinc-800 disabled:text-zinc-600 text-white font-semibold rounded-xl transition-all shadow-lg hover:shadow-indigo-500/25 disabled:shadow-none flex items-center justify-center gap-2 text-lg"
                            >
                                {isGenerating ? (
                                    <>
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                        Generating Audio... {generationProgress}%
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="w-5 h-5" />
                                        Generate Audio
                                    </>
                                )}
                            </button>
                        </div>
                    )}

                    {error && (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-3 text-red-400 text-sm animate-in fade-in">
                            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                            <p>{error}</p>
                        </div>
                    )}
                </div>

                {/* Right Column: Results (Visible only in TTS mode) */}
                {appMode === 'TTS' && (
                    <div className="lg:col-span-5 space-y-6">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                                <History className="w-5 h-5 text-indigo-400" />
                                Generated History
                            </h2>
                            {generatedItems.length > 0 && (
                                <div className="flex items-center gap-3">
                                    <span className="text-xs text-zinc-500">{generatedItems.length} items</span>
                                    <button 
                                        onClick={() => setGeneratedItems([])}
                                        className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 hover:bg-red-400/10 px-2 py-1 rounded-md transition-all"
                                        title="Clear All History"
                                    >
                                        <Trash2 className="w-3 h-3" />
                                        Clear All
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="space-y-4">
                            {generatedItems.length === 0 ? (
                                <div className="h-64 border-2 border-dashed border-zinc-800 rounded-2xl flex flex-col items-center justify-center text-zinc-500 p-8 text-center bg-zinc-900/20">
                                    <div className="bg-zinc-800/50 p-4 rounded-full mb-4">
                                        <Music className="w-8 h-8 opacity-50" />
                                    </div>
                                    <p className="font-medium text-zinc-400">No audio generated yet</p>
                                    <p className="text-sm mt-1">Select a persona and enter text to get started.</p>
                                </div>
                            ) : (
                                generatedItems.map((item) => (
                                    <AudioPlayer 
                                        key={item.id} 
                                        src={item.url} 
                                        title={`${item.persona} • ${item.speed}${item.effect !== AudioEffect.None ? ` • ${item.effect}` : ''}`}
                                        transcript={item.fullText}
                                    />
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>
        </main>
    </div>
  );
};

export default App;

import { GoogleGenAI, Modality } from "@google/genai";
import { VoicePersona, PersonaVoiceMap, SpeechSpeed, AudioEffect } from "../types";
import { createWavBlob, decodeBase64, decodeAudioData, processAudio, audioBufferToInt16, decodeFileAudioData } from "../utils/audioUtils";

// Initialize the client. API_KEY is expected to be in the environment.
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function transcribeMedia(
  mediaData: { data: string; mimeType: string },
  language: string = "Auto-detect"
): Promise<string> {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing. Please set REACT_APP_API_KEY or select one if available.");
  }

  let langInstruction = "Detect the language of the audio automatically.";
  if (language && language !== "Auto-detect") {
      langInstruction = `The spoken language in the audio is ${language}.`;
  }

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        parts: [
          {
            inlineData: {
              data: mediaData.data,
              mimeType: mediaData.mimeType,
            },
          },
          { text: `Transcribe the spoken content from this media file exactly as it is. ${langInstruction} Output only the transcription text. Do not add descriptions or timestamps. Formatting Rule: For languages like Khmer, Thai, or Japanese, DO NOT insert spaces between every word. Only insert spaces at natural phrase boundaries (commas) or sentence endings.` },
        ],
      },
    ],
  });

  return response.text || "";
}

export async function generateSpeech(
  text: string,
  language: string,
  persona: VoicePersona,
  speed: SpeechSpeed,
  effect: AudioEffect,
  pitch: number = 0,
  speechVolume: number = 1.0,
  backgroundMusicArrayBuffer: ArrayBuffer | null = null,
  musicVolume: number = 0.2
): Promise<{ blob: Blob; duration: number }> {
  
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing. Please set REACT_APP_API_KEY or select one if available.");
  }

  // Map speed to descriptive prompt instructions
  let speedInstruction = "";
  switch (speed) {
    case SpeechSpeed.Slow:
      speedInstruction = "Speak slowly.";
      break;
    case SpeechSpeed.Fast:
      speedInstruction = "Speak quickly.";
      break;
    case SpeechSpeed.Normal:
    default:
      speedInstruction = "Speak at a normal, natural pace.";
      break;
  }

  // Language instruction
  let languageInstruction = "";
  if (language && language !== "Auto-detect") {
    languageInstruction = `Language: ${language}`;
  }

  let base64Audio: string | undefined;

  // Use Specialized TTS Model for Prebuilt Voices
  const voiceName = PersonaVoiceMap[persona];

  const promptText = `
    Task: Speak the following text.
    ${languageInstruction}
    Persona: ${persona} (Tone: natural, expressive, appropriate for the character).
    Speed: ${speedInstruction}
    
    Text to speak:
    "${text}"
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: promptText }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voiceName },
        },
      },
    },
  });

  const candidate = response.candidates?.[0];
  base64Audio = candidate?.content?.parts?.[0]?.inlineData?.data;

  if (!base64Audio) {
    throw new Error("No audio data returned from Gemini.");
  }

  const rawBytes = decodeBase64(base64Audio);
  
  // Default Gemini Output: 24000Hz Mono
  const sampleRate = 24000;
  
  // Check if processing is required
  const needsProcessing = effect !== AudioEffect.None || pitch !== 0 || speechVolume !== 1.0 || backgroundMusicArrayBuffer !== null;

  // Fast path: No processing
  if (!needsProcessing) {
      const pcmData = new Int16Array(rawBytes.buffer);
      const wavBlob = createWavBlob(pcmData, sampleRate, 1);
      const duration = pcmData.length / sampleRate;
      return { blob: wavBlob, duration };
  }

  // Apply Audio Processing (Effects, Pitch, Volume, Mixing)
  try {
      // 1. Create Context
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate });
      
      // 2. Decode Speech
      const inputBuffer = await decodeAudioData(rawBytes, audioContext, sampleRate, 1);
      
      // 3. Decode Background Music if present
      let bgMusicBuffer: AudioBuffer | null = null;
      if (backgroundMusicArrayBuffer) {
        bgMusicBuffer = await decodeFileAudioData(backgroundMusicArrayBuffer, audioContext);
      }

      // 4. Process & Mix
      const processedBuffer = await processAudio(
          inputBuffer, 
          effect, 
          pitch, 
          speechVolume, 
          bgMusicBuffer, 
          musicVolume
      );
      
      // 5. Encode back to Int16 PCM
      const processedPcm = audioBufferToInt16(processedBuffer);
      
      // 6. Create WAV Blob (Stereo if mixed or effected)
      const wavBlob = createWavBlob(
          processedPcm, 
          processedBuffer.sampleRate, 
          processedBuffer.numberOfChannels
      );
      
      // Cleanup
      if (audioContext.state !== 'closed') {
          await audioContext.close();
      }

      return { blob: wavBlob, duration: processedBuffer.duration };
  } catch (processingError) {
      console.error("Audio processing failed:", processingError);
      // Fallback to raw audio if processing fails
      const pcmData = new Int16Array(rawBytes.buffer);
      const wavBlob = createWavBlob(pcmData, sampleRate, 1);
      const duration = pcmData.length / sampleRate;
      return { blob: wavBlob, duration };
  }
}

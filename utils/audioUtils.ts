
import { AudioEffect } from "../types";

/**
 * Decodes a base64 string into a Uint8Array of bytes.
 */
export function decodeBase64(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Decodes raw PCM data into an AudioBuffer.
 * Gemini 2.5 Flash TTS typically returns 24kHz mono PCM.
 */
export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext | OfflineAudioContext, // Allow both context types
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      // Convert Int16 to Float32 [-1.0, 1.0]
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

/**
 * Decodes a standard audio file (WAV, MP3, etc.) ArrayBuffer into an AudioBuffer.
 * Uses the browser's native decoding.
 */
export async function decodeFileAudioData(
  fileData: ArrayBuffer,
  ctx: BaseAudioContext
): Promise<AudioBuffer> {
   // copy buffer because decodeAudioData detaches it
   const bufferCopy = fileData.slice(0);
   return await ctx.decodeAudioData(bufferCopy);
}

/**
 * Resamples an AudioBuffer to a target sample rate.
 */
export async function resampleAudio(audioBuffer: AudioBuffer, targetSampleRate: number): Promise<AudioBuffer> {
  // If sample rates match, return original (or close enough)
  if (audioBuffer.sampleRate === targetSampleRate) {
    return audioBuffer;
  }

  const offlineCtx = new OfflineAudioContext(
    audioBuffer.numberOfChannels,
    audioBuffer.duration * targetSampleRate,
    targetSampleRate
  );

  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);

  return await offlineCtx.startRendering();
}

/**
 * Processes audio with Effects, Pitch, Volume, and Background Music using OfflineAudioContext.
 */
export async function processAudio(
  inputBuffer: AudioBuffer,
  effect: AudioEffect,
  pitch: number = 0,
  speechVolume: number = 1.0,
  bgMusicBuffer: AudioBuffer | null = null,
  musicVolume: number = 0.5
): Promise<AudioBuffer> {
  // If no processing is needed (defaults)
  if (effect === AudioEffect.None && pitch === 0 && speechVolume === 1.0 && !bgMusicBuffer) {
    return inputBuffer;
  }

  // Calculate pitch resampling ratio
  // 100 cents = 1 semitone. detune.value is in cents.
  let detuneCents = pitch * 100;

  // Auto-pitch shift for Cartoonish effect
  if (effect === AudioEffect.Cartoonish) {
      detuneCents += 500; // ~5 semitones up
  }

  // Calculate new duration based on pitch/speed change
  const playbackRate = Math.pow(2, detuneCents / 1200);
  const newSpeechDuration = inputBuffer.duration / playbackRate;

  // Add tail for effects
  let tailSeconds = 0.1;
  if (effect === AudioEffect.SoftReverb) tailSeconds = 1.5;
  else if (effect === AudioEffect.HeavyReverb) tailSeconds = 3.0;
  else if (effect === AudioEffect.Echo) tailSeconds = 2.0;
  else if (effect === AudioEffect.DeepSpace) tailSeconds = 4.0;
  
  const totalLengthSeconds = newSpeechDuration + tailSeconds;
  
  // Create offline context (Stereo for effects/music)
  const sampleRate = inputBuffer.sampleRate;
  const offlineCtx = new OfflineAudioContext(
    2, 
    Math.ceil(totalLengthSeconds * sampleRate),
    sampleRate
  );

  // --- 1. Speech Path ---
  const speechSource = offlineCtx.createBufferSource();
  speechSource.buffer = inputBuffer;
  speechSource.detune.value = detuneCents;

  const speechGain = offlineCtx.createGain();
  speechGain.gain.value = speechVolume;

  // Effect Routing
  switch (effect) {
    case AudioEffect.SoftReverb:
    case AudioEffect.HeavyReverb: {
       const dryGain = offlineCtx.createGain();
       dryGain.gain.value = 1.0;
       
       const convolver = offlineCtx.createConvolver();
       const duration = effect === AudioEffect.HeavyReverb ? 3.0 : 1.5;
       const decay = effect === AudioEffect.HeavyReverb ? 2.0 : 4.5;
       convolver.buffer = createImpulseResponse(offlineCtx, duration, decay);
       
       const wetGain = offlineCtx.createGain();
       wetGain.gain.value = effect === AudioEffect.HeavyReverb ? 0.5 : 0.25;

       speechSource.connect(dryGain);
       dryGain.connect(speechGain);

       speechSource.connect(convolver);
       convolver.connect(wetGain);
       wetGain.connect(speechGain);
       break;
    }
    case AudioEffect.Echo: {
       const dryGain = offlineCtx.createGain();
       dryGain.gain.value = 1.0;

       const delay = offlineCtx.createDelay();
       delay.delayTime.value = 0.3; // 300ms delay
       
       const feedback = offlineCtx.createGain();
       feedback.gain.value = 0.4; 
       
       const wetGain = offlineCtx.createGain();
       wetGain.gain.value = 0.5;

       speechSource.connect(dryGain);
       dryGain.connect(speechGain);

       speechSource.connect(delay);
       delay.connect(wetGain);
       wetGain.connect(speechGain);

       delay.connect(feedback);
       feedback.connect(delay);
       break;
    }
    case AudioEffect.Robotic: {
        // Ring Modulator
        const oscillator = offlineCtx.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.value = 50; 
        
        const ringModGain = offlineCtx.createGain();
        ringModGain.gain.value = 0.0; // Carrier mode
        
        oscillator.connect(ringModGain.gain);
        
        speechSource.connect(ringModGain);
        ringModGain.connect(speechGain);
        oscillator.start(0);
        break;
    }
    case AudioEffect.DeepSpace: {
        // Lowpass + Heavy Reverb
        const filter = offlineCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 500;
        filter.Q.value = 0.5;
        
        const dryGain = offlineCtx.createGain();
        dryGain.gain.value = 0.4;

        const convolver = offlineCtx.createConvolver();
        convolver.buffer = createImpulseResponse(offlineCtx, 4.0, 1.5); 
        
        const wetGain = offlineCtx.createGain();
        wetGain.gain.value = 0.8; 

        speechSource.connect(filter);
        
        filter.connect(dryGain);
        dryGain.connect(speechGain);
        
        filter.connect(convolver);
        convolver.connect(wetGain);
        wetGain.connect(speechGain);
        break;
    }
    case AudioEffect.Underwater: {
        // Lowpass + Slow LFO modulation
        const filter = offlineCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 300;
        
        const lfo = offlineCtx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.2; 
        
        const lfoGain = offlineCtx.createGain();
        lfoGain.gain.value = 200; 
        
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        
        speechSource.connect(filter);
        filter.connect(speechGain);
        lfo.start(0);
        break;
    }
    case AudioEffect.Cartoonish: {
        // High Pass + Fast Vibrato (plus auto-pitch shift above)
        const filter = offlineCtx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 300;

        const lfo = offlineCtx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 6; // Fast vibrato
        
        const lfoGain = offlineCtx.createGain();
        lfoGain.gain.value = 50; 
        
        lfo.connect(lfoGain);
        lfoGain.connect(speechSource.detune);
        
        speechSource.connect(filter);
        filter.connect(speechGain);
        lfo.start(0);
        break;
    }
    default:
       // None
       speechSource.connect(speechGain);
       break;
  }

  // Connect speech bus to destination
  speechGain.connect(offlineCtx.destination);
  speechSource.start(0);


  // --- 2. Background Music Path ---
  if (bgMusicBuffer) {
    const musicSource = offlineCtx.createBufferSource();
    musicSource.buffer = bgMusicBuffer;
    musicSource.loop = true; // Loop music if shorter than speech
    
    const musicGain = offlineCtx.createGain();
    musicGain.gain.value = musicVolume;
    
    musicSource.connect(musicGain);
    musicGain.connect(offlineCtx.destination);
    
    musicSource.start(0);
  }

  return await offlineCtx.startRendering();
}

/**
 * Generates a synthetic impulse response for reverb.
 */
function createImpulseResponse(ctx: BaseAudioContext, duration: number, decay: number): AudioBuffer {
  const length = ctx.sampleRate * duration;
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  const left = impulse.getChannelData(0);
  const right = impulse.getChannelData(1);

  for (let i = 0; i < length; i++) {
    const n = i / length;
    // Simple noise with exponential decay
    const val = (Math.random() * 2 - 1) * Math.pow(1 - n, decay);
    left[i] = val;
    right[i] = val;
  }
  return impulse;
}

/**
 * Converts an AudioBuffer back to interleaved Int16Array PCM data.
 */
export function audioBufferToInt16(buffer: AudioBuffer): Int16Array {
  const numChannels = buffer.numberOfChannels;
  const length = buffer.length;
  const result = new Int16Array(length * numChannels);
  
  for (let i = 0; i < length; i++) {
    for (let channel = 0; channel < numChannels; channel++) {
      const sample = buffer.getChannelData(channel)[i];
      // Hard clip to [-1, 1]
      const s = Math.max(-1, Math.min(1, sample));
      // Convert to Int16
      result[i * numChannels + channel] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
  }
  return result;
}

/**
 * Wraps raw PCM data in a WAV file container so it can be played by standard <audio> elements or downloaded.
 */
export function createWavBlob(pcmData: Int16Array, sampleRate: number = 24000, numChannels: number = 1): Blob {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  // RIFF identifier
  writeString(view, 0, 'RIFF');
  // file length
  view.setUint32(4, 36 + pcmData.byteLength, true);
  // RIFF type
  writeString(view, 8, 'WAVE');
  // format chunk identifier
  writeString(view, 12, 'fmt ');
  // format chunk length
  view.setUint32(16, 16, true);
  // sample format (raw)
  view.setUint16(20, 1, true);
  // channel count
  view.setUint16(22, numChannels, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sample rate * block align)
  view.setUint32(28, sampleRate * numChannels * 2, true);
  // block align (channel count * bytes per sample)
  view.setUint16(32, numChannels * 2, true);
  // bits per sample
  view.setUint16(34, 16, true);
  // data chunk identifier
  writeString(view, 36, 'data');
  // data chunk length
  view.setUint32(40, pcmData.byteLength, true);

  return new Blob([header, pcmData], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

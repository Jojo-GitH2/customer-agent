import { useState, useRef, useEffect, useCallback } from 'react';
import VapiModule from '@vapi-ai/web';

const VapiClass = VapiModule.default || VapiModule;

// ── Singleton VAPI instance ──
let vapiInstance = null;

function getVapi() {
  if (!vapiInstance) {
    vapiInstance = new VapiClass(import.meta.env.VITE_VAPI_KEY);
  }
  return vapiInstance;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    if (vapiInstance) {
      vapiInstance.stop();
      vapiInstance = null;
    }
  });
}

export default function SupportWidget({ session }) {
  if (!session?.user) return null;

  const [isOpen, setIsOpen] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [status, setStatus] = useState('Ready');
  const [textInput, setTextInput] = useState('');
  const [transcript, setTranscript] = useState([
    { role: 'system', text: 'Idle. Click Initiate Session to begin.' },
  ]);
  const logRef = useRef(null);
  const callActiveRef = useRef(false);
  const inputRef = useRef(null);
  const ringRef = useRef(null);
  const micStreamRef = useRef(null);

  useEffect(() => {
    callActiveRef.current = callActive;
  }, [callActive]);

  const addLog = useCallback((text, role = 'system') => {
    setTranscript((prev) => [...prev, { role, text }]);
  }, []);

  const releaseMic = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(track => track.stop());
      micStreamRef.current = null;
    }
  }, []);


  // Auto-scroll transcript
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [transcript]);

  // Ringing sound during connecting state
  useEffect(() => {
    if (connecting) {
      const audio = new Audio('/assets/ring.mp3');
      audio.loop = true;
      audio.volume = 0.5;
      audio.play().catch(() => {});
      ringRef.current = audio;
    } else {
      if (ringRef.current) {
        ringRef.current.pause();
        ringRef.current.currentTime = 0;
        ringRef.current = null;
      }
    }

    return () => {
      if (ringRef.current) {
        ringRef.current.pause();
        ringRef.current = null;
      }
    };
  }, [connecting]);

  // VAPI event listeners
  // VAPI event listeners
  useEffect(() => {
    const vapi = getVapi();

    const onCallStart = () => {
      setCallActive(true);
      setConnecting(false);
      setStatus('Active');
      addLog('Session established. Agent listening...');
    };

    const onCallEnd = () => {
      setCallActive(false);
      setIsMuted(false);
      setConnecting(false);
      setStatus('Disconnected');
      addLog('Session ended.');
      releaseMic();
    };

    const onError = (e) => {
      const errorType = e?.error?.message?.type || e?.error?.error?.type;
      if (errorType === 'ejected' || errorType === 'no-room') {
        console.log('Call room closed (normal).');
        releaseMic();
        return;
      }

      console.error('Vapi Error:', JSON.stringify(e, null, 2));
      setConnecting(false);
      setCallActive(false);
      setStatus('Error');
      const detail = e?.error?.message?.msg || e?.error?.message || e?.message || JSON.stringify(e);
      addLog(`Error: ${detail}`);
      releaseMic();
    };

    const onSpeechStart = () => {
      // Backup: if agent speaks, call is definitely active
      if (!callActiveRef.current) {
        setCallActive(true);
        setConnecting(false);
        setStatus('Active');
        addLog('Session established. Agent listening...');
      }
    };

    const onMessage = (msg) => {
      // Backup: if any message arrives while still "connecting", force active
      if (!callActiveRef.current && (msg.type === 'transcript' || msg.type === 'tool-calls')) {
        setCallActive(true);
        setConnecting(false);
        setStatus('Active');
      }

      if (msg.type === 'transcript' && msg.transcriptType === 'final') {
        const role = msg.role === 'user' ? 'user' : 'assistant';
        addLog(msg.transcript, role);
      }
    };

    vapi.on('call-start', onCallStart);
    vapi.on('call-end', onCallEnd);
    vapi.on('error', onError);
    vapi.on('speech-start', onSpeechStart);
    vapi.on('message', onMessage);

    return () => {
      vapi.off('call-start', onCallStart);
      vapi.off('call-end', onCallEnd);
      vapi.off('error', onError);
      vapi.off('speech-start', onSpeechStart);
      vapi.off('message', onMessage);

      if (callActiveRef.current) {
        vapi.stop();
      }
      releaseMic();
    };
  }, [addLog, releaseMic]);

  
  const handleInitiateSession = async () => {
    if (callActive || connecting) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 48000, echoCancellation: true, noiseSuppression: true }
      });
      micStreamRef.current = stream;
    } catch (e) {
      console.log('Mic pre-check:', e.message);
    }

    // // Force standard sample rate to avoid Krisp errors
    // try {
    //   const stream = await navigator.mediaDevices.getUserMedia({
    //     audio: { sampleRate: 48000, echoCancellation: true, noiseSuppression: true }
    //   });
    //   // Release immediately — just primes the browser to use 48kHz
    //   stream.getTracks().forEach(track => track.stop());
    // } catch (e) {
    //   // Mic permission denied or unavailable — VAPI will handle this
    //   console.log('Mic pre-check:', e.message);
    // }

    const vapi = getVapi();
    setConnecting(true);
    setStatus('Connecting...');
    addLog('Initiating secure connection...');

    try {
      await vapi.start(import.meta.env.VITE_ASSISTANT_ID, {
        variableValues: {
          user_id: session.user.id,
          user_email: session.user.email,
          access_token: session.access_token,
          current_date: new Date().toISOString(),
          user_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      });
    } catch (err) {
      console.error('Error initiating call:', err);
      setConnecting(false);
      setStatus('Error');
      addLog('Failed to connect.');
    }
  };

  const handleDisconnect = () => {
    getVapi().stop();
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    getVapi().setMuted(next);
    setIsMuted(next);
    addLog(next ? 'Microphone muted.' : 'Microphone unmuted.');
  };
  // Focus the panel when it opens
  const panelRef = useRef(null);

  useEffect(() => {
    if (isOpen && panelRef.current) {
      panelRef.current.focus();
    }
  }, [isOpen]);
  const handleSendText = () => {
    const message = textInput.trim();
    if (!message || !callActive) return;

    getVapi().send({
      type: 'add-message',
      message: {
        role: 'user',
        content: message,
      },
    });

    addLog(message, 'user');
    setTextInput('');

    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendText();
    }
  };

  return (
    <div className="fixed bottom-6 right-6 flex flex-col items-end z-40">
      {/* Support Card */}
      {isOpen && (
        <div className="w-80 bg-white border border-slate-200 shadow-xl mb-4 flex flex-col">
          {/* Header */}
          <div className="bg-primary text-white p-3 flex justify-between items-center">
            <span className="text-sm font-medium">Support Agent</span>
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close support panel"
              className="text-slate-300 hover:text-white text-lg leading-none focus:outline-none focus:ring-2 focus:ring-white/50 rounded"
            >
              &times;
            </button>
          </div>

          {/* Identity Bar */}
          <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500 break-all">
            Identity: <span className="font-medium text-slate-700">{session.user.email}</span>
          </div>

          {/* Body */}
          <div className="p-4 flex flex-col h-[380px]">
            <p aria-live="assertive"
              aria-atomic="true"
              className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-2">
              Status: {status}
            </p>

            {/* Audit Log */}
            <div
              ref={logRef}
              role="log"
              aria-live="polite"
              aria-label="Conversation transcript"
              tabIndex={0}
              className="flex-1 border border-slate-200 bg-slate-50 p-3 overflow-y-auto text-xs font-mono text-slate-600 mb-3 flex flex-col gap-1 focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {transcript.map((entry, i) => {
                let className, label;
                if (entry.role === 'user') {
                  className = 'text-accent';
                  label = 'Client';
                } else if (entry.role === 'assistant') {
                  className = 'text-primary font-semibold';
                  label = 'Agent';
                } else {
                  className = 'text-slate-400 italic';
                  label = 'System';
                }
                return (
                  <div key={i} className={className}>
                    [{label}] {entry.text}
                  </div>
                );
              })}
            </div>

            {/* Text Input — visible during active call */}
            {callActive && (
              <div className="flex gap-2 mb-3">
                <input
                  ref={inputRef}
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message..."
                  className="flex-1 border border-slate-300 px-3 py-1.5 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:border-primary"
                />
                <button
                  onClick={handleSendText}
                  disabled={!textInput.trim()}
                  className="px-3 py-1.5 bg-primary text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Send
                </button>
              </div>
            )}

            {/* Call Controls */}
            <div className="flex gap-2">
              {!callActive && !connecting && (
                <button
                  onClick={handleInitiateSession}
                  className="flex-1 bg-primary text-white border border-primary py-2 text-sm font-medium hover:bg-slate-800 transition-colors"
                >
                  Initiate Session
                </button>
              )}
              {connecting && (
                <button
                  disabled
                  className="flex-1 bg-primary text-white border border-primary py-2 text-sm font-medium opacity-50"
                >
                  Connecting...
                </button>
              )}
              {callActive && (
                <>
                  <button
                    onClick={handleDisconnect}
                    className="flex-1 bg-red-600 text-white border border-red-600 py-2 text-sm font-medium hover:bg-red-700 transition-colors"
                  >
                    Disconnect
                  </button>
                  <button
                    onClick={handleToggleMute}
                    aria-pressed={isMuted}
                    aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`px-4 border py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary/50 ${isMuted
                      ? 'bg-slate-200 text-slate-700 border-slate-300'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                  >
                    {isMuted ? 'Unmute' : 'Mute Mic'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Button */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="h-14 w-14 rounded-full bg-primary text-white shadow-lg flex items-center justify-center hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/50 focus:ring-offset-2" aria-label="Toggle support agent"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-6 w-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
          />
        </svg>
      </button>
    </div>
  );
}
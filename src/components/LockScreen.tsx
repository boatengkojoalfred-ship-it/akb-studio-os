import React, { useState, useEffect, useRef } from 'react';
import {
  Fingerprint,
  Lock,
  Unlock,
  KeyRound,
  Delete,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  ShieldCheck,
} from 'lucide-react';
import { getAccraTimeInfo } from '../utils/time';

interface LockScreenProps {
  isLocked: boolean;
  heroPortrait: string;
  onUnlock: () => void;
}

const getSafeTimeInfo = () => {
  try {
    return getAccraTimeInfo();
  } catch {
    const now = new Date();
    return {
      timeString: now.toLocaleTimeString(),
      dateString: now.toDateString(),
      greeting: 'Welcome',
      timeZone: 'GMT',
    };
  }
};

export const LockScreen: React.FC<LockScreenProps> = ({
  isLocked,
  heroPortrait,
  onUnlock,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState('');
  const [isError, setIsError] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [timeInfo, setTimeInfo] = useState(getSafeTimeInfo);

  // Custom PIN Setup Mode State
  const [isSetupMode, setIsSetupMode] = useState(false);
  const [setupStep, setSetupStep] = useState<1 | 2>(1);
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupSuccess, setSetupSuccess] = useState(false);

  useEffect(() => {
    if (!isLocked) {
      setPin('');
      setIsError(false);
      setIsSetupMode(false);
      setSetupStep(1);
      setFirstPin('');
      setConfirmPin('');
      setSetupError(null);
      setSetupSuccess(false);
      return;
    }

    // Auto-focus container & window for immediate keyboard input
    setTimeout(() => {
      containerRef.current?.focus();
      window.focus();
    }, 50);

    // Update time ticker
    const timer = setInterval(() => {
      setTimeInfo(getSafeTimeInfo());
    }, 1000);

    // Auto-prompt Touch ID on lock screen show
    triggerTouchId();

    return () => clearInterval(timer);
  }, [isLocked]);

  const triggerTouchId = async () => {
    if (isSetupMode) return;
    try {
      if (window.akbStudio && typeof window.akbStudio.canPromptTouchID === 'function') {
        const canPrompt = await window.akbStudio.canPromptTouchID();
        if (canPrompt) {
          const success = await window.akbStudio.promptTouchID('Unlock AKB Studio OS');
          if (success) {
            handleSuccessfulUnlock();
          }
        }
      }
    } catch (err) {
      console.warn('Touch ID trigger notice:', err);
    }
  };

  const handleDigitPress = (digit: string) => {
    if (isSetupMode) {
      handleSetupDigit(digit);
      return;
    }

    if (pin.length < 4) {
      const newPin = pin + digit;
      setPin(newPin);
      if (newPin.length === 4) {
        checkPin(newPin);
      }
    }
  };

  const handleDeleteDigit = () => {
    if (isSetupMode) {
      if (setupStep === 1) {
        setFirstPin((prev) => prev.slice(0, -1));
      } else {
        setConfirmPin((prev) => prev.slice(0, -1));
      }
      setSetupError(null);
      return;
    }

    setPin((prev) => prev.slice(0, -1));
    setIsError(false);
  };

  const checkPin = async (inputPin: string) => {
    setIsVerifying(true);
    try {
      if (window.akbStudio && typeof window.akbStudio.verifyPin === 'function') {
        const isValid = await window.akbStudio.verifyPin(inputPin);
        if (isValid) {
          handleSuccessfulUnlock();
        } else {
          setIsError(true);
          setTimeout(() => {
            setPin('');
            setIsError(false);
          }, 800);
        }
      } else {
        const fallbackPin = '1234';
        if (inputPin === fallbackPin) {
          handleSuccessfulUnlock();
        } else {
          setIsError(true);
          setTimeout(() => {
            setPin('');
            setIsError(false);
          }, 800);
        }
      }
    } catch {
      setIsError(true);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSuccessfulUnlock = () => {
    setPin('');
    setIsError(false);
    onUnlock();
  };

  // Custom PIN Setup Logic
  const startPinSetup = () => {
    setPin('');
    setIsError(false);
    setFirstPin('');
    setConfirmPin('');
    setSetupStep(1);
    setSetupError(null);
    setSetupSuccess(false);
    setIsSetupMode(true);
  };

  const cancelPinSetup = () => {
    setIsSetupMode(false);
    setSetupStep(1);
    setFirstPin('');
    setConfirmPin('');
    setSetupError(null);
  };

  const saveSetupPin = async (candidate: string, expected: string) => {
    if (candidate === expected) {
      try {
        if (window.akbStudio && typeof window.akbStudio.setPin === 'function') {
          await window.akbStudio.setPin(candidate);
        } else if (window.akbStudio && typeof window.akbStudio.saveSettings === 'function') {
          await window.akbStudio.saveSettings({ pinCode: candidate });
        }
        setSetupSuccess(true);
        setTimeout(() => {
          setSetupSuccess(false);
          setIsSetupMode(false);
          setFirstPin('');
          setConfirmPin('');
          handleSuccessfulUnlock();
        }, 1000);
      } catch (err) {
        setSetupError('Failed to save PIN to settings.json');
      }
    } else {
      setSetupError('PIN mismatch! Try re-entering.');
      setTimeout(() => {
        setConfirmPin('');
        setSetupStep(1);
        setFirstPin('');
        setSetupError(null);
      }, 1200);
    }
  };

  const handleClear = () => {
    if (isSetupMode) {
      if (setupStep === 2) {
        if (confirmPin.length > 0) {
          setConfirmPin('');
          setSetupError(null);
        } else {
          setSetupStep(1);
          setFirstPin('');
          setSetupError(null);
        }
      } else {
        if (firstPin.length > 0) {
          setFirstPin('');
          setSetupError(null);
        } else {
          cancelPinSetup();
        }
      }
    } else {
      setPin('');
      setIsError(false);
    }
  };

  const handleEnterSubmit = () => {
    if (isSetupMode) {
      if (setupStep === 1 && firstPin.length === 4) {
        setSetupStep(2);
      } else if (setupStep === 2 && confirmPin.length === 4) {
        saveSetupPin(confirmPin, firstPin);
      }
    } else {
      if (pin.length === 4 && !isVerifying) {
        checkPin(pin);
      }
    }
  };

  const handleSetupDigit = async (digit: string) => {
    setSetupError(null);

    if (setupStep === 1) {
      if (firstPin.length < 4) {
        const next = firstPin + digit;
        setFirstPin(next);
        if (next.length === 4) {
          setTimeout(() => {
            setSetupStep(2);
          }, 250);
        }
      }
    } else {
      if (confirmPin.length < 4) {
        const next = confirmPin + digit;
        setConfirmPin(next);
        if (next.length === 4) {
          saveSetupPin(next, firstPin);
        }
      }
    }
  };

  // Keyboard support: 0-9 enters digits, Backspace/Delete deletes, Escape clears, Enter submits
  useEffect(() => {
    if (!isLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isVerifying || setupSuccess) return;

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if ((e.key >= '0' && e.key <= '9') || (e.code.startsWith('Numpad') && e.key >= '0' && e.key <= '9')) {
        e.preventDefault();
        e.stopPropagation();
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteDigit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClear();
      } else if (e.key === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        e.stopPropagation();
        handleEnterSubmit();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    isLocked,
    isSetupMode,
    setupStep,
    pin,
    firstPin,
    confirmPin,
    isVerifying,
    setupSuccess,
  ]);

  if (!isLocked) return null;

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between p-8 sm:p-12 bg-black/85 backdrop-blur-3xl text-white select-none animate-in fade-in duration-200 outline-none"
    >
      {/* Top Accra Time & Date */}
      <div className="flex flex-col items-center text-center mt-2 sm:mt-6">
        <div className="flex items-center gap-2 text-xs font-semibold text-studio-emerald uppercase tracking-widest mb-1">
          <Clock className="w-4 h-4" />
          <span>Accra, Ghana (GMT)</span>
        </div>
        <div className="text-4xl sm:text-5xl font-mono font-bold tracking-tight">
          {timeInfo.timeString}
        </div>
        <div className="text-xs sm:text-sm text-slate-400 mt-1">
          {timeInfo.dateString}
        </div>
      </div>

      {/* Center: Setup Mode OR Unlock Mode */}
      <div className="flex flex-col items-center max-w-sm w-full">
        {isSetupMode ? (
          // ==================== PIN SETUP MODE ====================
          <div className="flex flex-col items-center w-full animate-in fade-in duration-200">
            <div className="relative mb-3">
              <div className="w-16 h-16 rounded-full bg-studio-emerald/20 text-studio-emerald border border-studio-emerald/40 flex items-center justify-center shadow-lg">
                <KeyRound className="w-8 h-8" />
              </div>
            </div>

            <h3 className="text-lg font-bold">
              {setupSuccess ? 'PIN Saved Successfully!' : 'Set Custom 4-Digit PIN'}
            </h3>
            <p className="text-xs text-slate-300 mt-1 text-center min-h-[18px]">
              {setupSuccess ? (
                <span className="text-studio-emerald flex items-center justify-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saved in settings.json! Unlocking...
                </span>
              ) : setupError ? (
                <span className="text-rose-400 flex items-center justify-center gap-1 font-semibold">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {setupError}
                </span>
              ) : setupStep === 1 ? (
                'Step 1 of 2: Enter new 4-digit PIN'
              ) : (
                'Step 2 of 2: Re-enter your PIN to confirm'
              )}
            </p>

            {/* PIN Dots for Setup Mode */}
            <div className={`flex gap-3 my-5 ${setupError ? 'animate-bounce' : ''}`}>
              {[0, 1, 2, 3].map((idx) => {
                const currentLen = setupStep === 1 ? firstPin.length : confirmPin.length;
                return (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full transition-all ${
                      setupSuccess
                        ? 'bg-studio-emerald ring-2 ring-emerald-300 scale-110 shadow-lg'
                        : setupError
                        ? 'bg-rose-500 scale-110'
                        : currentLen > idx
                        ? 'bg-studio-emerald scale-110 shadow-md ring-2 ring-emerald-400/50'
                        : 'bg-white/20'
                    }`}
                  />
                );
              })}
            </div>

            {/* Numeric Keypad for Setup */}
            <div className="grid grid-cols-3 gap-3 w-64">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  onClick={() => handleDigitPress(digit)}
                  className="h-13 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-lg font-semibold flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
                >
                  {digit}
                </button>
              ))}

              <button
                onClick={cancelPinSetup}
                className="h-13 rounded-2xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white text-xs font-semibold flex items-center justify-center transition-all cursor-pointer"
                title="Cancel Setup"
              >
                Cancel
              </button>

              <button
                onClick={() => handleDigitPress('0')}
                className="h-13 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-lg font-semibold flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
              >
                0
              </button>

              <button
                onClick={handleDeleteDigit}
                className="h-13 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-slate-400 hover:text-white flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>
        ) : (
          // ==================== NORMAL UNLOCK MODE ====================
          <div className="flex flex-col items-center w-full animate-in fade-in duration-200">
            {/* Headshot Portrait */}
            <div className="relative mb-3">
              {heroPortrait ? (
                <img
                  src={heroPortrait}
                  alt="Alfred Boateng"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-4 ring-studio-emerald shadow-2xl"
                />
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-2xl font-black ring-4 ring-studio-emerald shadow-2xl">
                  AKB
                </div>
              )}
              <div className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-studio-emerald text-white shadow-md">
                <Lock className="w-3.5 h-3.5" />
              </div>
            </div>

            <h3 className="text-base sm:text-lg font-bold">Alfred Boateng</h3>
            <p className="text-xs text-slate-400 mt-0.5">Studio OS Locked</p>

            {/* PIN Indicators */}
            <div className={`flex gap-3 my-5 ${isError ? 'animate-bounce' : ''}`}>
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full transition-all ${
                    isError
                      ? 'bg-rose-500 scale-110 ring-2 ring-rose-400'
                      : pin.length > idx
                      ? 'bg-studio-emerald scale-110 shadow-md ring-2 ring-emerald-400/50'
                      : 'bg-white/20'
                  }`}
                />
              ))}
            </div>

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-3 w-64">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  onClick={() => handleDigitPress(digit)}
                  className="h-13 sm:h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-lg font-semibold flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
                >
                  {digit}
                </button>
              ))}

              {/* Touch ID Trigger */}
              <button
                onClick={triggerTouchId}
                className="h-13 sm:h-14 rounded-2xl bg-studio-emerald/20 hover:bg-studio-emerald/30 text-studio-emerald active:scale-95 flex items-center justify-center transition-all cursor-pointer border border-studio-emerald/30"
                title="Authenticate with Touch ID Fingerprint"
              >
                <Fingerprint className="w-6 h-6" />
              </button>

              <button
                onClick={() => handleDigitPress('0')}
                className="h-13 sm:h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-lg font-semibold flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
              >
                0
              </button>

              <button
                onClick={handleDeleteDigit}
                className="h-13 sm:h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-slate-400 hover:text-white flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
                title="Delete Digit"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            {/* Set / Change PIN Button */}
            <button
              onClick={startPinSetup}
              className="mt-4 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 hover:text-white border border-white/10 hover:border-studio-emerald transition-all shadow-sm"
              title="Configure your custom 4-digit PIN"
            >
              <KeyRound className="w-3.5 h-3.5 text-studio-emerald" />
              <span>Set / Change PIN</span>
            </button>
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] sm:text-xs text-slate-400 mt-2">
        <span className="flex items-center gap-1">
          <Fingerprint className="w-3.5 h-3.5 text-studio-emerald" />
          Touch ID Fingerprint
        </span>
        <span>•</span>
        <span className="flex items-center gap-1">
          <KeyRound className="w-3.5 h-3.5 text-studio-emerald" />
          Custom 4-Digit PIN
        </span>
        <span>•</span>
        <span>Cmd+L / Touch Bar to Lock</span>
      </div>
    </div>
  );
};

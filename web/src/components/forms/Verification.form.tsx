import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';

interface VerificationFormProps {
  email?: string; // Email del usuario a verificar
  onVerified?: (data: any) => void;
  lastSentAt?: number; // timestamp del último envío de código
  initialCode?: string; // Código para auto-verificación desde enlace
}

export const VerificationForm: React.FC<VerificationFormProps> = ({
  email: propEmail,
  onVerified,
  lastSentAt,
  initialCode,
}) => {
  const { signInWithVerification } = useAuth();
  const [code, setCode] = useState('');
  const [email, setEmail] = useState(propEmail || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [canResend, setCanResend] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [lastSent, setLastSent] = useState<number | null>(typeof lastSentAt === 'number' ? lastSentAt : null);
  const [resendSecondsLeft, setResendSecondsLeft] = useState<number>(0);
  const [autoVerifying, setAutoVerifying] = useState(false);

  const RESEND_COOLDOWN_MS = 60 * 1000;
  const isEmailValid = (value: string) => /.+@.+\..+/.test(value.trim());

  const normalizeErrorMessage = (message: string): string => {
    try {
      const parsed = JSON.parse(message);
      if (parsed?.message) return String(parsed.message);
      if (parsed?.error) return String(parsed.error);
      return message;
    } catch {
      return message;
    }
  };

  // Autollenar email y código si vienen en la URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchParams = new URLSearchParams(window.location.search);
    const urlCode = searchParams?.get('code');
    const urlEmail = searchParams?.get('email');
    if (urlCode) setCode(urlCode);
    if (urlEmail) setEmail(urlEmail);
  }, []);

  // Auto-verificar si se proporciona código por URL (o props) + email
  useEffect(() => {
    if (autoVerifying) return; // Evitar verificaciones múltiples

    const shouldAutoVerify = (initialCode || code) && email;
    if (shouldAutoVerify) {
      setAutoVerifying(true);
      // Pequeño delay para asegurar que los states estén actualizados
      const timer = setTimeout(() => {
        handleSubmit(new Event('submit') as any);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [autoVerifying, initialCode, code, email]);

  // Habilitar reenviar: si nunca se ha enviado, permitir; si ya se envió, aplicar cooldown.
  useEffect(() => {
    const tick = () => {
      const emailOk = isEmailValid(email);
      if (!emailOk) {
        setCanResend(false);
        setResendSecondsLeft(0);
        return;
      }

      if (lastSent === null) {
        setCanResend(true);
        setResendSecondsLeft(0);
        return;
      }

      const elapsed = Date.now() - lastSent;
      const remaining = Math.max(RESEND_COOLDOWN_MS - elapsed, 0);
      const secondsLeft = Math.ceil(remaining / 1000);
      setResendSecondsLeft(secondsLeft);
      setCanResend(remaining === 0);
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [lastSent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      // Enviar { email, code } para verificación manual
      const verificationData = { email, code };

      const res = await fetch(`/api/auth/individual/auth/email/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(verificationData),
        credentials: 'include',
      });

      const contentType = res.headers.get('content-type');
      let data: any = null;

      // Manejo seguro de respuesta JSON
      if (contentType && contentType.includes('application/json')) {
        try {
          data = await res.json();
        } catch (parseError) {
          console.error('Error al parsear JSON:', parseError);
          throw new Error('Respuesta inválida del servidor');
        }
      } else {
        const text = await res.text();
        const message = text || 'Respuesta inesperada del servidor';
        setError(normalizeErrorMessage(message));
        return;
      }

      if (!res.ok) {
        throw new Error(data.message || data.error || 'Error al verificar la cuenta');
      }

      setSuccess('¡Cuenta verificada! Iniciando sesión automáticamente...');

      // ✅ Auto-login (la cookie HttpOnly ya fue seteada por el BFF)
      signInWithVerification(data);

      // Callback si existe
      if (onVerified) onVerified(data);

    } catch (err: any) {
      const rawMessage = err?.message || 'Error desconocido al verificar la cuenta';
      setError(normalizeErrorMessage(rawMessage));
      console.error('Verification error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResendLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/auth/individual/auth/email/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'No se pudo reenviar el código');
      setSuccess('Código reenviado. Revisa tu correo.');
      setLastSent(Date.now());
    } catch (err: any) {
      setError(err.message || 'Error al reenviar el código');
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {autoVerifying && loading ? (
        <div className="text-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-primary">Verificando tu cuenta automáticamente...</p>
        </div>
      ) : (
        <>
          {/* Si el formulario fue activado desde RegisterForm (propEmail), ocultamos el input de email
              y usamos el email pasado por props. Si no, mostramos el input para que el usuario lo ingrese. */}
          {propEmail ? (
            <div className="text-sm text-muted-foreground leading-relaxed">Se ha enviado un código a tu correo. Introduce el código abajo.</div>
          ) : (
            <>
              <label className="text-sm text-foreground font-semibold">Correo electrónico:</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="h-12 w-full rounded-xl border border-border bg-background/60 px-4 text-sm text-foreground focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none"
                placeholder="tu@email.com"
                required
              />
            </>
          )}
          <label className="text-sm text-foreground font-semibold">Código de verificación (6 dígitos):</label>
          <input
            type="text"
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            maxLength={6}
            className="h-12 w-full rounded-xl border border-border bg-background/60 px-4 text-sm text-foreground focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none"
            placeholder="000000"
            required
          />
          {error && <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-center text-sm font-semibold text-destructive">{error}</div>}
          {success && <div className="rounded-xl border border-secondary/20 bg-secondary/10 px-4 py-3 text-center text-sm font-semibold text-secondary">{success}</div>}
          <button
            type="submit"
            className={`h-12 w-full rounded-xl border border-accent text-base font-extrabold tracking-[0.02em] shadow-lg transition-colors ${loading ? 'bg-accent/40 text-foreground/50 cursor-not-allowed' : 'bg-accent text-accent-foreground hover:bg-accent/90'}`}
            disabled={loading}
          >
            {loading ? 'Verificando...' : 'Verificar cuenta'}
          </button>
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              className={`h-10 rounded-xl border border-accent px-4 text-sm font-semibold text-accent bg-transparent hover:bg-accent/10 transition-colors ${!canResend ? 'opacity-50 cursor-not-allowed' : ''}`}
              disabled={!canResend || resendLoading}
              onClick={handleResend}
            >
              {resendLoading ? 'Enviando...' : 'Reenviar código'}
            </button>
            {!canResend && (
              <p className="text-xs text-muted-foreground">
                {resendSecondsLeft > 0
                  ? `Espera ${resendSecondsLeft}s antes de reenviar`
                  : 'Ingresa un correo válido para reenviar'}
              </p>
            )}
          </div>
        </>
      )}
    </form>
  );
};

export default VerificationForm;

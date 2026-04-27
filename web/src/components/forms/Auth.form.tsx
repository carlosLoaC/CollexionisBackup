'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { brandFont } from '@/components/shell/brand-font';
import { LoginForm } from './Login.form';
import { RecoverForm } from './Recover.form';
import { RegisterForm } from './Register.form';
import VerificationForm from './Verification.form';

export type AuthMode = 'login' | 'register' | 'recover' | 'verify';

function isAuthMode(value: string | null): value is AuthMode {
  return value === 'login' || value === 'register' || value === 'recover' || value === 'verify';
}

function AuthForm() {
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<AuthMode>('login');
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [pendingLastSentAt, setPendingLastSentAt] = useState<number | undefined>(undefined);

  useEffect(() => {
    const urlMode = searchParams?.get('mode');
    if (isAuthMode(urlMode)) {
      setMode(urlMode);
    }

    const urlEmail = searchParams?.get('email');
    if (urlEmail) {
      setPendingEmail(urlEmail);
    }
  }, [searchParams]);

  useEffect(() => {
    const handler = (e: any) => {
      if (e.detail?.mode) setMode(e.detail.mode);
    };
    window.addEventListener('auth:switch', handler);
    return () => window.removeEventListener('auth:switch', handler);
  }, []);

  const getTitle = () => {
    switch (mode) {
      case 'register':
        return 'Crea tu Cuenta';
      case 'recover':
        return 'Recupera tu Contraseña';
      case 'verify':
        return 'Verifica tu Cuenta';
      default:
        return 'Iniciar Sesión';
    }
  };

  const formVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -10 },
  };

  const AuthLinkButton = ({
    onClick,
    children,
  }: {
    onClick: () => void;
    children: ReactNode;
  }) => (
    <button
      onClick={onClick}
      className="font-semibold text-[hsl(var(--cx-accent))] hover:underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-[hsl(var(--cx-accent))] rounded"
      type="button"
    >
      {children}
    </button>
  );

  return (
    <div
      className="
        w-full max-w-[420px]
        bg-transparent
        p-0
        flex flex-col items-center justify-center
      "
    >
      <div className="w-full">
        {/* Title */}
        <motion.h1
          key={`title-${mode}`}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mb-4 text-center"
        >
          <span className={[brandFont.className, 'text-xl sm:text-2xl font-semibold tracking-tight'].join(' ')}>
            {getTitle()}
          </span>
        </motion.h1>

        {/* Forms */}
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            variants={formVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="w-full"
          >
            {mode === 'login' && <LoginForm setMode={setMode} />}

            {mode === 'register' && (
              <RegisterForm
                hideLoginLink
                onRegistered={(email) => {
                  setPendingEmail(email);
                  setPendingLastSentAt(Date.now());
                  setMode('verify');
                }}
              />
            )}

            {mode === 'recover' && <RecoverForm />}

            {mode === 'verify' && (
              <VerificationForm
                email={pendingEmail || undefined}
                lastSentAt={pendingEmail ? pendingLastSentAt : undefined}
                onVerified={() => setMode('login')}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Footer links */}
        <div className="mt-5 w-full text-center text-sm">
          {mode === 'login' && (
            <p className="text-muted-foreground">
              ¿No tienes cuenta?{' '}
              <AuthLinkButton onClick={() => setMode('register')}>Regístrate</AuthLinkButton>
            </p>
          )}

          {mode === 'register' && (
            <p className="text-muted-foreground">
              ¿Ya tienes cuenta?{' '}
              <AuthLinkButton onClick={() => setMode('login')}>Inicia sesión</AuthLinkButton>
            </p>
          )}

          {mode === 'recover' && (
            <p className="text-muted-foreground">
              ¿Recordaste tu contraseña?{' '}
              <AuthLinkButton onClick={() => setMode('login')}>Volver</AuthLinkButton>
            </p>
          )}

          {mode !== 'verify' && (
            <p className="text-muted-foreground mt-2">
              ¿Ya tienes un código?{' '}
              <AuthLinkButton onClick={() => setMode('verify')}>Verificar cuenta</AuthLinkButton>
            </p>
          )}

          {mode === 'verify' && (
            <p className="text-muted-foreground mt-2">
              ¿Ya estás verificado?{' '}
              <AuthLinkButton onClick={() => setMode('login')}>Iniciar sesión</AuthLinkButton>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default AuthForm;

'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

// ResetPasswordFormDto: DTO for password reset form
export type ResetPasswordFormDto = {
  newPassword: string;
  confirmNewPassword: string;
};

// ResetPasswordFormSchema: Zod schema for password reset form validation
export const ResetPasswordFormSchema = z.object({
  newPassword: z.string().min(6, { message: 'La contraseña debe tener al menos 6 caracteres' }),
  confirmNewPassword: z.string().min(6, { message: 'La confirmación debe tener al menos 6 caracteres' }),
});

import { Button } from '@/components/ui/button';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Loader2, Lock } from 'lucide-react';

const AUTH_INPUT_CLASS = `
  h-12
  rounded-xl
  pl-11
  bg-background/60
  border-[hsl(var(--cx-border))]
  text-foreground
  placeholder:text-muted-foreground
  focus-visible:ring-2
  focus-visible:ring-[hsl(var(--cx-accent))]
  focus-visible:border-[hsl(var(--cx-accent))]
`;

const AUTH_PRIMARY_BUTTON_CLASS = `
  w-full
  h-12
  rounded-xl
  border border-[hsl(var(--cx-accent))]
  bg-accent
  text-accent-foreground
  text-base
  font-extrabold
  tracking-[0.02em]
  shadow-lg
  hover:bg-accent/90
  transition-colors
`;

interface ResetPasswordFormProps {
  token: string;
}

export const ResetPasswordForm = ({ token }: ResetPasswordFormProps) => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const form = useForm<ResetPasswordFormDto>({
    resolver: zodResolver(ResetPasswordFormSchema),
    defaultValues: {
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const onSubmit = async (data: ResetPasswordFormDto) => {
    // Validar que las contraseñas coincidan
    if (data.newPassword !== data.confirmNewPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch('/api/auth/individual/auth/password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: data.newPassword }),
        credentials: 'include',
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message || 'Error al restablecer contraseña');
      }

      setSuccess(true);

      // Redirigir al login después de 2 segundos
      setTimeout(() => {
        router.push('/');
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al restablecer contraseña');
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="p-4 text-sm text-secondary bg-secondary/10 rounded-xl border border-secondary/20">
        ¡Contraseña establecida exitosamente! Redirigiendo al login...
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        {error && (
          <div className="p-3.5 text-sm text-destructive bg-destructive/10 rounded-xl border border-destructive/20">
            {error}
          </div>
        )}

        <FormField
          control={form.control}
          name="newPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">Nueva Contraseña</FormLabel>
              <FormControl>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    {...field}
                    placeholder="Nueva Contraseña"
                    type="password"
                    className={AUTH_INPUT_CLASS}
                    disabled={isLoading}
                  />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="confirmNewPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">Confirmar Nueva Contraseña</FormLabel>
              <FormControl>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    {...field}
                    placeholder="Confirmar Nueva Contraseña"
                    type="password"
                    className={AUTH_INPUT_CLASS}
                    disabled={isLoading}
                  />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className={AUTH_PRIMARY_BUTTON_CLASS} disabled={isLoading}>
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {isLoading ? 'Estableciendo...' : 'Establecer Nueva Contraseña'}
        </Button>
      </form>
    </Form>
  );
};

'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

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
import { Loader2, Mail } from 'lucide-react';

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

// ForgotPasswordSchema: Zod schema for password recovery form validation
export const ForgotPasswordSchema = z.object({
  email: z.string().email({ message: 'Ingresa un email válido' }),
});

// El tipo de los valores del formulario se infiere del schema.
type FormValues = z.infer<typeof ForgotPasswordSchema>;

export const RecoverForm = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(ForgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (data: FormValues) => {
    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch('/api/auth/individual/auth/password/reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: data.email }),
        credentials: 'include',
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message || 'Error al enviar el enlace');
      }

      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar el enlace');
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="space-y-4">
        <div className="p-4 text-sm text-secondary bg-secondary/10 rounded-xl border border-secondary/20">
          ¡Enlace enviado! Revisa tu correo electrónico.
        </div>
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

        <p className="text-sm text-center text-muted-foreground leading-relaxed">
          Ingresa tu correo electrónico y te enviaremos un enlace para recuperar tu cuenta.
        </p>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">Email</FormLabel>
              <FormControl>
                <div className="relative">
                  <Mail
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    {...field}
                    placeholder="Email"
                    type="email"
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
          {isLoading ? 'Enviando…' : 'Enviar enlace'}
        </Button>
      </form>
    </Form>
  );
};

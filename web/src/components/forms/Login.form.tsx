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
import { useAuth } from '@/hooks/useAuth';
import { Loader2, Lock, Mail } from 'lucide-react';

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

export const LoginSchema = z.object({
  email: z.string().email({ message: 'Ingresa un email válido' }),
  password: z.string().min(6, {
    message: 'La contraseña debe tener al menos 6 caracteres',
  }),
});

type FormValues = z.infer<typeof LoginSchema>;

interface LoginFormProps {
  setMode: (mode: 'register' | 'recover') => void;
}

export const LoginForm = ({ setMode }: LoginFormProps) => {
  const { signIn } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: FormValues) => {
    try {
      setIsLoading(true);
      setError(null);
      await signIn(data.email, data.password);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error desconocido al iniciar sesión'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 w-full">

        {error && (
          <div className="
            rounded-xl
            border border-destructive/30
            bg-destructive/10
            px-4 py-3.5
            text-sm font-semibold text-destructive
          ">
            {error}
          </div>
        )}

        {/* Email */}
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">Email</FormLabel>
              <FormControl>
                <div className="relative">
                  <Mail
                    className="
                      absolute left-3 top-1/2 -translate-y-1/2
                      h-5 w-5
                      text-[hsl(var(--cx-text-muted))]
                    "
                  />
                  <Input
                    {...field}
                    type="email"
                    placeholder="Email"
                    disabled={isLoading}
                    className={AUTH_INPUT_CLASS}
                  />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Password */}
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">Contraseña</FormLabel>
              <FormControl>
                <div className="relative">
                  <Lock
                    className="
                      absolute left-3 top-1/2 -translate-y-1/2
                      h-5 w-5
                      text-[hsl(var(--cx-text-muted))]
                    "
                  />
                  <Input
                    {...field}
                    type="password"
                    placeholder="Contraseña"
                    disabled={isLoading}
                    className={AUTH_INPUT_CLASS}
                  />
                </div>
              </FormControl>

              <div className="text-right">
                <button
                  type="button"
                  onClick={() => setMode('recover')}
                  disabled={isLoading}
                  className="
                    text-sm font-semibold
                    text-[hsl(var(--cx-accent))]
                    hover:underline
                    underline-offset-4
                  "
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>

              <FormMessage />
            </FormItem>
          )}
        />

        {/* Submit */}
        <Button
          type="submit"
          disabled={isLoading}
          className={AUTH_PRIMARY_BUTTON_CLASS}
        >
          {isLoading && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          {isLoading ? 'Iniciando sesión…' : 'Iniciar sesión'}
        </Button>
      </form>
    </Form>
  );
};

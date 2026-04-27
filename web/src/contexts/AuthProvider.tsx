'use client';

import { ActorProvider } from '@/contexts';
import React from 'react';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return <ActorProvider>{children}</ActorProvider>;
}

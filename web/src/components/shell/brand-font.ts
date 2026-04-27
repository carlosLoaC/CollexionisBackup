import { Cormorant_Garamond, Plus_Jakarta_Sans } from 'next/font/google';

export const brandFont = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['600', '700'],
  style: ['normal', 'italic'],
});

export const uiFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal'],
});

'use client';

import { Gem, Moon, Scroll, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const SunIcon = Sun as React.ComponentType<React.SVGProps<SVGSVGElement>>;
const MoonIcon = Moon as React.ComponentType<React.SVGProps<SVGSVGElement>>;
const GemIcon = Gem as React.ComponentType<React.SVGProps<SVGSVGElement>>;
const ScrollIcon = Scroll as React.ComponentType<React.SVGProps<SVGSVGElement>>;

export function ThemeSwitcher() {
  const { setTheme, theme } = useTheme();

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="shadow-lg">
            <SunIcon className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 petrolio:-rotate-90 petrolio:scale-0 amatista:-rotate-90 amatista:scale-0" />
            <MoonIcon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            <GemIcon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all petrolio:rotate-0 petrolio:scale-100" />
            <ScrollIcon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all amatista:rotate-0 amatista:scale-100" />
            <span className="sr-only">Cambiar tema</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={() => setTheme('petrolio')} className="cursor-pointer">
            <GemIcon className="mr-2 h-4 w-4" />
            <span className="font-medium">Petrolio</span>
          </DropdownMenuItem>

          <DropdownMenuItem onClick={() => setTheme('amatista')} className="cursor-pointer">
            <ScrollIcon className="mr-2 h-4 w-4" />
            <span className="font-medium">Amatista</span>
          </DropdownMenuItem>

          <DropdownMenuItem onClick={() => setTheme('light')} className="cursor-pointer">
            <SunIcon className="mr-2 h-4 w-4" />
            <span className="font-medium">Claro</span>
          </DropdownMenuItem>

          <DropdownMenuItem onClick={() => setTheme('dark')} className="cursor-pointer">
            <MoonIcon className="mr-2 h-4 w-4" />
            <span className="font-medium">Oscuro</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

'use client';

import { Check, Gem, Moon, Scroll } from 'lucide-react';
import { useTheme } from 'next-themes';

import { Button } from '@/components/ui/button';
import { cn } from '@/utils/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const MoonIcon = Moon as React.ComponentType<React.SVGProps<SVGSVGElement>>;
const GemIcon = Gem as React.ComponentType<React.SVGProps<SVGSVGElement>>;
const ScrollIcon = Scroll as React.ComponentType<React.SVGProps<SVGSVGElement>>;
const CheckIcon = Check as React.ComponentType<React.SVGProps<SVGSVGElement>>;

const THEME_OPTIONS = [
  { key: 'petrolio', label: 'Petrolio', icon: GemIcon },
  { key: 'amatista', label: 'Amatista', icon: ScrollIcon },
  { key: 'dark', label: 'Oscuro', icon: MoonIcon },
] as const;

export function ThemeSwitcher() {
  const { setTheme, theme } = useTheme();
  const activeTheme = theme === 'amatista' || theme === 'dark' ? theme : 'petrolio';
  const activeOption = THEME_OPTIONS.find((option) => option.key === activeTheme) || THEME_OPTIONS[0];
  const ActiveIcon = activeOption.icon;

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="border-border/70 bg-card/90 text-foreground shadow-xl backdrop-blur-md supports-[backdrop-filter]:bg-card/78"
          >
            <ActiveIcon className="h-[1.15rem] w-[1.15rem]" />
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-border/70 bg-accent text-accent-foreground shadow-sm">
              <CheckIcon className="h-2.5 w-2.5" />
            </span>
            <span className="sr-only">Cambiar tema</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 border-border/70 bg-card/95 p-1.5 text-foreground shadow-2xl backdrop-blur-xl supports-[backdrop-filter]:bg-card/86">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isActive = option.key === activeTheme;

            return (
              <DropdownMenuItem
                key={option.key}
                onClick={() => setTheme(option.key)}
                className={cn(
                  'cursor-pointer rounded-xl px-3 py-2 transition-colors',
                  isActive && 'bg-accent text-accent-foreground focus:bg-accent focus:text-accent-foreground'
                )}
              >
                <Icon className="mr-2 h-4 w-4" />
                <span className="flex-1 font-medium">{option.label}</span>
                {isActive ? <CheckIcon className="h-4 w-4" /> : null}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

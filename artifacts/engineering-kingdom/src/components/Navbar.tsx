import { Link } from 'wouter';
import { Home, User, BookOpen, Settings } from 'lucide-react';
import { useAppState } from '@/lib/stateStore';
import { Button } from '@/components/ui/button';
import DollAvatar from './DollAvatar';

export default function Navbar() {
  const [state, setState] = useAppState();
  const activeDoll = state.dolls[state.activeDollIndex];

  return (
    <nav className="sticky top-0 z-50 bg-card border-b-2 border-card-border shadow-md">
      <div className="mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-xl text-primary hover:scale-105 transition-transform" data-testid="link-home">
            <Home className="w-6 h-6" />
            <span className="hidden sm:inline">Engineering Kingdom</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/equations" data-testid="link-equations">
            <Button variant="ghost" size="sm" className="gap-2">
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">Equations</span>
            </Button>
          </Link>
          
          <Link href="/doll-studio" data-testid="link-doll-studio">
            <Button variant="ghost" size="sm" className="gap-2">
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">Doll Studio</span>
            </Button>
          </Link>

          <div className="flex items-center gap-2 px-2 py-1 bg-muted rounded-lg" data-testid="active-doll-display">
            <DollAvatar doll={activeDoll} size={32} />
            <span className="text-sm font-medium hidden sm:inline">{activeDoll.name}</span>
          </div>
        </div>
      </div>
    </nav>
  );
}

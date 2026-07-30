import { useAppState, updateDoll } from '@/lib/stateStore';
import { Button } from '@/components/ui/button';
import { Palette, Ruler, Microscope } from 'lucide-react';

export default function LearningLensSelector() {
  const [state] = useAppState();
  const activeDoll = state.dolls[state.activeDollIndex];
  const currentLens = activeDoll.learningLens;

  const handleLensChange = (lens: 'picture' | 'builder' | 'engineer') => {
    updateDoll(state.activeDollIndex, { learningLens: lens });
  };

  return (
    <div className="flex gap-2 p-2 bg-muted rounded-lg" data-testid="learning-lens-selector">
      <Button
        variant={currentLens === 'picture' ? 'default' : 'ghost'}
        size="sm"
        onClick={() => handleLensChange('picture')}
        className="gap-2"
        data-testid="lens-button-picture"
      >
        <Palette className="w-4 h-4" />
        Picture Play
      </Button>
      
      <Button
        variant={currentLens === 'builder' ? 'default' : 'ghost'}
        size="sm"
        onClick={() => handleLensChange('builder')}
        className="gap-2"
        data-testid="lens-button-builder"
      >
        <Ruler className="w-4 h-4" />
        Builder Math
      </Button>
      
      <Button
        variant={currentLens === 'engineer' ? 'default' : 'ghost'}
        size="sm"
        onClick={() => handleLensChange('engineer')}
        className="gap-2"
        data-testid="lens-button-engineer"
      >
        <Microscope className="w-4 h-4" />
        Engineer Math
      </Button>
    </div>
  );
}

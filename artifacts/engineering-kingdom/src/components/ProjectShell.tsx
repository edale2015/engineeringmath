import { useState, ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAppState, updatePreferences } from '@/lib/stateStore';
import DollAvatar, { type DollPose } from './DollAvatar';
import LearningLensSelector from './LearningLensSelector';

interface ProjectShellProps {
  projectId: string;
  title: string;
  buildTab: ReactNode;
  testTab: ReactNode;
  mathTab: ReactNode;
  workedExampleTab: ReactNode;
  calculusTab: ReactNode;
  optimizeTab: ReactNode;
  safetyFactor?: number;
  cost?: number;
  score?: number;
  dollPose?: DollPose;
  /** Called whenever the active tab changes (lifted so parent can show/hide FormulaDock). */
  onTabChange?: (tab: string) => void;
}

export default function ProjectShell({
  projectId,
  title,
  buildTab,
  testTab,
  mathTab,
  workedExampleTab,
  calculusTab,
  optimizeTab,
  safetyFactor,
  cost,
  score,
  dollPose = 'idle',
  onTabChange,
}: ProjectShellProps) {
  const [state] = useAppState();
  const activeDoll = state.dolls[state.activeDollIndex];
  const initialTab = (typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('tab') ?? 'build'
    : 'build');
  const [activeTab, setActiveTab] = useState(initialTab);

  return (
    <div className="min-h-screen bg-background">
      {/* Project Header */}
      <div className="bg-card border-b-2 border-card-border p-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <DollAvatar doll={activeDoll} size={48} showPose={dollPose} />
            <div>
              <h1 className="text-2xl font-bold text-foreground">{title}</h1>
              <p className="text-sm text-muted-foreground">Project: {projectId}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {safetyFactor !== undefined && (
              <div className="text-center" data-testid="safety-factor-display">
                <div className="text-xs text-muted-foreground">Safety Factor</div>
                <Badge
                  variant={safetyFactor >= 1 ? 'default' : 'destructive'}
                  className="text-lg font-mono font-bold"
                >
                  {safetyFactor.toFixed(2)}
                </Badge>
              </div>
            )}
            
            {cost !== undefined && (
              <div className="text-center" data-testid="cost-display">
                <div className="text-xs text-muted-foreground">Cost</div>
                <Badge variant="secondary" className="text-lg font-mono font-bold">
                  ${cost.toFixed(0)}
                </Badge>
              </div>
            )}
            
            {score !== undefined && (
              <div className="text-center" data-testid="score-display">
                <div className="text-xs text-muted-foreground">Score</div>
                <Badge variant="outline" className="text-lg font-mono font-bold">
                  {score.toFixed(0)}
                </Badge>
              </div>
            )}

            <LearningLensSelector />

            {/* Settings toggle — sound & reduced-motion */}
            <div className="flex items-center gap-1 px-2 py-1 bg-muted rounded-lg text-xs">
              <button
                title={state.preferences.soundEnabled ? 'Mute' : 'Unmute'}
                onClick={() => updatePreferences({ soundEnabled: !state.preferences.soundEnabled })}
                className="px-1.5 py-0.5 rounded hover:bg-background transition"
                data-testid="toggle-sound"
              >
                {state.preferences.soundEnabled ? '🔊' : '🔇'}
              </button>
              <button
                title={state.preferences.reducedMotion ? 'Normal speed' : 'Slow animations'}
                onClick={() => updatePreferences({ reducedMotion: !state.preferences.reducedMotion })}
                className={`px-1.5 py-0.5 rounded transition font-mono ${state.preferences.reducedMotion ? 'bg-primary text-primary-foreground' : 'hover:bg-background'}`}
                data-testid="toggle-reduced-motion"
              >
                🐢
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="max-w-7xl mx-auto p-4">
        <Tabs value={activeTab} onValueChange={tab => { setActiveTab(tab); onTabChange?.(tab); }}>
          <TabsList className="grid grid-cols-3 lg:grid-cols-6 w-full mb-4">
            <TabsTrigger value="build" data-testid="tab-build">Build</TabsTrigger>
            <TabsTrigger value="test" data-testid="tab-test">Test</TabsTrigger>
            <TabsTrigger value="math" data-testid="tab-math">Math</TabsTrigger>
            <TabsTrigger value="worked" data-testid="tab-worked">Example</TabsTrigger>
            <TabsTrigger value="calculus" data-testid="tab-calculus">Calculus</TabsTrigger>
            <TabsTrigger value="optimize" data-testid="tab-optimize">Optimize</TabsTrigger>
          </TabsList>

          <TabsContent value="build" className="mt-0">
            <Card className="p-6 border-2">
              {buildTab}
            </Card>
          </TabsContent>

          <TabsContent value="test" className="mt-0">
            <Card className="p-6 border-2">
              {testTab}
            </Card>
          </TabsContent>

          <TabsContent value="math" className="mt-0">
            <Card className="p-6 border-2">
              {mathTab}
            </Card>
          </TabsContent>

          <TabsContent value="worked" className="mt-0">
            <Card className="p-6 border-2">
              {workedExampleTab}
            </Card>
          </TabsContent>

          <TabsContent value="calculus" className="mt-0">
            <Card className="p-6 border-2">
              {calculusTab}
            </Card>
          </TabsContent>

          <TabsContent value="optimize" className="mt-0">
            <Card className="p-6 border-2">
              {optimizeTab}
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

import { Link } from 'wouter';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAppState } from '@/lib/stateStore';
import { projectDefinitions, worlds } from '@/lib/data/projectDefinitions';
import Navbar from '@/components/Navbar';

export default function KingdomMap() {
  const [state] = useAppState();

  const totalProjects = projectDefinitions.length;
  const completedProjects = Object.values(state.progress).filter((p) => p.safePassed).length;
  const totalTests = Object.values(state.progress).reduce((sum, p) => sum + p.testsRun, 0);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="max-w-7xl mx-auto p-6">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold text-foreground mb-4 animate-slide-up">
            Engineering Kingdom
          </h1>
          <p className="text-xl text-muted-foreground mb-6">
            Build structures, run simulations, and master physics through adventure
          </p>
          
          <div className="flex justify-center gap-6 flex-wrap">
            <div className="text-center">
              <div className="text-4xl font-bold text-primary">{completedProjects}</div>
              <div className="text-sm text-muted-foreground">Projects Complete</div>
            </div>
            <div className="text-center">
              <div className="text-4xl font-bold text-secondary">{totalTests}</div>
              <div className="text-sm text-muted-foreground">Tests Run</div>
            </div>
            <div className="text-center">
              <div className="text-4xl font-bold text-accent">{Object.keys(state.learnedEquations).length}</div>
              <div className="text-sm text-muted-foreground">Equations Learned</div>
            </div>
          </div>
        </div>

        {/* Project Worlds */}
        {worlds.map((world) => {
          const worldProjects = projectDefinitions.filter((p) => p.world === world);
          
          return (
            <div key={world} className="mb-12">
              <h2 className="text-3xl font-bold text-foreground mb-6 flex items-center gap-3">
                <span className="w-2 h-8 bg-primary rounded-full"></span>
                {world} World
              </h2>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {worldProjects.map((project) => {
                  const progress = state.progress[project.id];
                  const completed = progress?.safePassed || false;
                  
                  return (
                    <Link key={project.id} href={`/projects/${project.id}`}>
                      <Card
                        className="p-6 h-full cursor-pointer hover:shadow-xl transition-all hover:scale-105 border-2 hover:border-primary"
                        data-testid={`project-card-${project.id}`}
                      >
                        <div className="text-5xl mb-3">{project.icon}</div>
                        <h3 className="text-lg font-bold text-foreground mb-2">{project.title}</h3>
                        <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                          {project.description}
                        </p>
                        
                        <div className="flex items-center justify-between">
                          <Badge variant={completed ? 'default' : 'outline'}>
                            {completed ? 'Complete' : 'Start'}
                          </Badge>
                          
                          {progress && (
                            <div className="text-right">
                              <div className="text-xs text-muted-foreground">Best Score</div>
                              <div className="font-mono font-bold text-sm">{progress.bestScore.toFixed(0)}</div>
                            </div>
                          )}
                        </div>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

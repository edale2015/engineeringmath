import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Search } from 'lucide-react';
import { useAppState, setState } from '@/lib/stateStore';
import { equationLibrary, searchEquations, getEquationsByDomain } from '@/lib/data/equationLibrary';
import EquationCard from '@/components/EquationCard';
import EquationDetail from '@/components/EquationDetail';
import Navbar from '@/components/Navbar';

const domains = [
  'All',
  'Mechanics',
  'Structures',
  'Fluids',
  'Flight',
  'Springs',
  'Projectile',
  'Electrical',
  'Pendulum',
];

export default function EquationNotebook() {
  const [state, updateState] = useAppState();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomain, setSelectedDomain] = useState('All');
  const [selectedEquation, setSelectedEquation] = useState<string | null>(null);

  const filteredEquations = searchQuery
    ? searchEquations(searchQuery)
    : getEquationsByDomain(selectedDomain);

  const selectedEq = selectedEquation
    ? equationLibrary.find((eq) => eq.id === selectedEquation)
    : null;

  const toggleLearned = (eqId: string) => {
    const newLearned = { ...state.learnedEquations };
    if (newLearned[eqId]) {
      delete newLearned[eqId];
    } else {
      newLearned[eqId] = true;
    }
    updateState({ learnedEquations: newLearned });
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="max-w-7xl mx-auto p-6">
        <h1 className="text-4xl font-bold text-foreground mb-6">Equation Notebook</h1>

        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search equations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              data-testid="input-search-equations"
            />
          </div>
        </div>

        {/* Domain Filter */}
        <div className="mb-6 flex flex-wrap gap-2">
          {domains.map((domain) => (
            <Button
              key={domain}
              variant={selectedDomain === domain ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setSelectedDomain(domain);
                setSearchQuery('');
              }}
              data-testid={`domain-filter-${domain.toLowerCase()}`}
            >
              {domain}
            </Button>
          ))}
        </div>

        {/* Stats */}
        <div className="mb-6 flex gap-6">
          <div>
            <div className="text-2xl font-bold text-primary">{filteredEquations.length}</div>
            <div className="text-sm text-muted-foreground">Equations Found</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-secondary">
              {Object.keys(state.learnedEquations).length}
            </div>
            <div className="text-sm text-muted-foreground">Learned</div>
          </div>
        </div>

        {/* Equation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEquations.map((equation) => (
            <div key={equation.id} className="relative">
              <EquationCard
                equation={equation}
                learned={state.learnedEquations[equation.id]}
                onClick={() => setSelectedEquation(equation.id)}
              />
              <Button
                variant="ghost"
                size="sm"
                className="absolute top-2 right-2"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLearned(equation.id);
                }}
                data-testid={`toggle-learned-${equation.id}`}
              >
                {state.learnedEquations[equation.id] ? '★' : '☆'}
              </Button>
            </div>
          ))}
        </div>

        {filteredEquations.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            No equations found matching your search.
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedEq && (
        <EquationDetail
          equation={selectedEq}
          onClose={() => setSelectedEquation(null)}
        />
      )}
    </div>
  );
}

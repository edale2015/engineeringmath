import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { X, BookOpen } from 'lucide-react';
import type { EquationEntry } from '@/lib/data/equationLibrary';

interface EquationDetailProps {
  equation: EquationEntry;
  onClose: () => void;
}

export default function EquationDetail({ equation, onClose }: EquationDetailProps) {
  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 border-2">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-foreground mb-2">{equation.title}</h2>
            <Badge>{equation.domain}</Badge>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} data-testid="button-close-equation">
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Formula */}
        <div className="mb-6 p-4 bg-primary/10 border-2 border-primary rounded-lg">
          <code className="font-mono text-2xl font-bold text-primary block text-center">
            {equation.formula}
          </code>
        </div>

        {/* Variables */}
        <div className="mb-6">
          <h3 className="font-bold text-lg mb-3 flex items-center gap-2">
            <BookOpen className="w-5 h-5" />
            Variables
          </h3>
          <div className="space-y-2">
            {equation.variables.map((variable) => (
              <div key={variable.symbol} className="p-3 bg-muted rounded-md">
                <div className="flex items-baseline gap-2 mb-1">
                  <code className="font-mono font-bold text-primary text-lg">{variable.symbol}</code>
                  <span className="font-semibold">{variable.name}</span>
                  <Badge variant="outline" className="ml-auto">{variable.unit}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{variable.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Assumptions */}
        <div className="mb-6">
          <h3 className="font-bold text-lg mb-2">Assumptions</h3>
          <p className="text-muted-foreground">{equation.assumptions}</p>
        </div>

        {/* Worked Problems */}
        {equation.workedProblems.map((problem, idx) => (
          <div key={idx} className="mb-6 p-4 bg-card border-2 border-card-border rounded-lg">
            <h3 className="font-bold text-lg mb-3">Worked Example {idx + 1}</h3>
            
            <div className="mb-3">
              <h4 className="font-semibold text-sm text-muted-foreground mb-1">Question</h4>
              <p className="text-foreground">{problem.question}</p>
            </div>

            <div className="mb-3">
              <h4 className="font-semibold text-sm text-muted-foreground mb-1">Known Values</h4>
              <div className="flex flex-wrap gap-2">
                {problem.knowns.map((known, i) => (
                  <Badge key={i} variant="secondary" className="font-mono">
                    {known.symbol} = {known.value} {known.unit}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="mb-3">
              <h4 className="font-semibold text-sm text-muted-foreground mb-1">Formula</h4>
              <code className="font-mono text-base block p-2 bg-muted rounded">{problem.formula}</code>
            </div>

            <div className="mb-3">
              <h4 className="font-semibold text-sm text-muted-foreground mb-1">Substitution</h4>
              <code className="font-mono text-base block p-2 bg-muted rounded">{problem.substitution}</code>
            </div>

            <div className="mb-3">
              <h4 className="font-semibold text-sm text-muted-foreground mb-1">Answer</h4>
              <div className="p-3 bg-primary/10 border-2 border-primary rounded-md">
                <code className="font-mono text-xl font-bold text-primary">
                  {problem.answer} {problem.unit}
                </code>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-sm text-muted-foreground mb-1">Reasonableness Check</h4>
              <p className="text-sm text-muted-foreground italic">{problem.reasonableness}</p>
            </div>
          </div>
        ))}

        {/* Related Projects */}
        {equation.projectIds.length > 0 && (
          <div className="mt-6">
            <h3 className="font-bold text-lg mb-2">Used in Projects</h3>
            <div className="flex flex-wrap gap-2">
              {equation.projectIds.map((pid) => (
                <Badge key={pid} variant="outline">
                  {pid.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

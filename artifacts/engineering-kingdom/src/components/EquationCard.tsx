import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { EquationEntry } from '@/lib/data/equationLibrary';

interface EquationCardProps {
  equation: EquationEntry;
  onClick?: () => void;
  learned?: boolean;
}

export default function EquationCard({ equation, onClick, learned }: EquationCardProps) {
  return (
    <Card
      className="p-4 cursor-pointer hover:shadow-lg transition-all hover:scale-[1.02] border-2"
      onClick={onClick}
      data-testid={`equation-card-${equation.id}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <h3 className="font-bold text-lg text-foreground">{equation.title}</h3>
        {learned && (
          <Badge variant="secondary" className="bg-accent text-accent-foreground">
            Learned
          </Badge>
        )}
      </div>
      
      <div className="mb-3 p-2 bg-muted rounded-md">
        <code className="font-mono text-base font-semibold text-primary">
          {equation.formula}
        </code>
      </div>
      
      <Badge variant="outline" className="mb-2">
        {equation.domain}
      </Badge>
      
      <p className="text-sm text-muted-foreground mt-2">
        {equation.variables.length} variables • {equation.workedProblems.length} worked example
        {equation.workedProblems.length !== 1 ? 's' : ''}
      </p>
    </Card>
  );
}

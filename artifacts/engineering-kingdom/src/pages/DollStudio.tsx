import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Shuffle } from 'lucide-react';
import { useAppState, updateDoll } from '@/lib/stateStore';
import { getItemsByCategory } from '@/lib/data/wardrobeCatalog';
import DollAvatar from '@/components/Navbar';
import Navbar from '@/components/Navbar';

const categories = [
  'hairStyle',
  'hat',
  'glasses',
  'shirt',
  'pants',
  'dress',
  'shoes',
  'facialHair',
  'tool',
  'backpack',
  'pet',
];

const categoryLabels: Record<string, string> = {
  hairStyle: 'Hair',
  hat: 'Hat',
  glasses: 'Glasses',
  shirt: 'Shirt',
  pants: 'Pants',
  dress: 'Dress',
  shoes: 'Shoes',
  facialHair: 'Facial Hair',
  tool: 'Tool',
  backpack: 'Backpack',
  pet: 'Pet',
};

export default function DollStudio() {
  const [state, setState] = useAppState();
  const [selectedCategory, setSelectedCategory] = useState('hairStyle');
  
  const activeDoll = state.dolls[state.activeDollIndex];

  const handleItemSelect = (itemId: string) => {
    updateDoll(state.activeDollIndex, { [selectedCategory]: itemId });
  };

  const handleNameChange = (name: string) => {
    updateDoll(state.activeDollIndex, { name });
  };

  const handleLensChange = (lens: 'picture' | 'builder' | 'engineer') => {
    updateDoll(state.activeDollIndex, { learningLens: lens });
  };

  const handleColorChange = (field: string, color: string) => {
    updateDoll(state.activeDollIndex, { [field]: color });
  };

  const handleRandomize = () => {
    const randomItem = (category: string) => {
      const items = getItemsByCategory(category);
      return items[Math.floor(Math.random() * items.length)].id;
    };

    updateDoll(state.activeDollIndex, {
      hairStyle: randomItem('hairStyle'),
      hairColor: `#${Math.floor(Math.random() * 16777215).toString(16)}`,
      hat: randomItem('hat'),
      glasses: randomItem('glasses'),
      shirt: randomItem('shirt'),
      pants: randomItem('pants'),
      dress: randomItem('dress'),
      shoes: randomItem('shoes'),
      facialHair: randomItem('facialHair'),
      tool: randomItem('tool'),
      backpack: randomItem('backpack'),
      pet: randomItem('pet'),
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <div className="max-w-7xl mx-auto p-6">
        <h1 className="text-4xl font-bold text-foreground mb-6">Doll Studio</h1>

        {/* Doll Selector */}
        <div className="flex gap-2 mb-6">
          {state.dolls.map((doll, idx) => (
            <Button
              key={doll.id}
              variant={state.activeDollIndex === idx ? 'default' : 'outline'}
              onClick={() => setState({ activeDollIndex: idx })}
              data-testid={`select-doll-${idx}`}
            >
              Doll {idx + 1}: {doll.name}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Doll Preview */}
          <Card className="p-6 border-2 lg:col-span-1">
            <div className="flex flex-col items-center">
              <div className="mb-4 p-4 bg-muted rounded-lg">
                <DollAvatar doll={activeDoll} size={200} />
              </div>

              <div className="w-full space-y-4">
                <div>
                  <Label htmlFor="doll-name">Name</Label>
                  <Input
                    id="doll-name"
                    value={activeDoll.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    data-testid="input-doll-name"
                  />
                </div>

                <div>
                  <Label>Learning Lens</Label>
                  <div className="grid grid-cols-1 gap-2 mt-2">
                    <Button
                      variant={activeDoll.learningLens === 'picture' ? 'default' : 'outline'}
                      onClick={() => handleLensChange('picture')}
                      size="sm"
                      data-testid="lens-picture"
                    >
                      Picture Play
                    </Button>
                    <Button
                      variant={activeDoll.learningLens === 'builder' ? 'default' : 'outline'}
                      onClick={() => handleLensChange('builder')}
                      size="sm"
                      data-testid="lens-builder"
                    >
                      Builder Math
                    </Button>
                    <Button
                      variant={activeDoll.learningLens === 'engineer' ? 'default' : 'outline'}
                      onClick={() => handleLensChange('engineer')}
                      size="sm"
                      data-testid="lens-engineer"
                    >
                      Engineer Math
                    </Button>
                  </div>
                </div>

                <div>
                  <Label htmlFor="skin-color">Skin Tone</Label>
                  <Input
                    id="skin-color"
                    type="color"
                    value={activeDoll.skin}
                    onChange={(e) => handleColorChange('skin', e.target.value)}
                    data-testid="input-skin-color"
                  />
                </div>

                <div>
                  <Label htmlFor="hair-color">Hair Color</Label>
                  <Input
                    id="hair-color"
                    type="color"
                    value={activeDoll.hairColor}
                    onChange={(e) => handleColorChange('hairColor', e.target.value)}
                    data-testid="input-hair-color"
                  />
                </div>

                <Button onClick={handleRandomize} className="w-full gap-2" data-testid="button-randomize">
                  <Shuffle className="w-4 h-4" />
                  Randomize
                </Button>
              </div>
            </div>
          </Card>

          {/* Wardrobe Items */}
          <Card className="p-6 border-2 lg:col-span-2">
            <h2 className="text-2xl font-bold mb-4">Wardrobe</h2>
            
            <Tabs value={selectedCategory} onValueChange={setSelectedCategory}>
              <TabsList className="grid grid-cols-4 lg:grid-cols-6 w-full mb-4">
                {categories.slice(0, 6).map((cat) => (
                  <TabsTrigger key={cat} value={cat} data-testid={`tab-${cat}`}>
                    {categoryLabels[cat]}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsList className="grid grid-cols-5 w-full mb-6">
                {categories.slice(6).map((cat) => (
                  <TabsTrigger key={cat} value={cat} data-testid={`tab-${cat}`}>
                    {categoryLabels[cat]}
                  </TabsTrigger>
                ))}
              </TabsList>

              {categories.map((category) => (
                <TabsContent key={category} value={category}>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {getItemsByCategory(category).map((item) => {
                      const isSelected = activeDoll[category as keyof typeof activeDoll] === item.id;
                      
                      return (
                        <Card
                          key={item.id}
                          className={`p-4 cursor-pointer hover:shadow-lg transition-all border-2 ${
                            isSelected ? 'border-primary bg-primary/10' : 'border-card-border'
                          }`}
                          onClick={() => handleItemSelect(item.id)}
                          data-testid={`item-${item.id}`}
                        >
                          <div className="text-center">
                            <div className="font-medium text-sm">{item.label}</div>
                            {isSelected && (
                              <Badge variant="default" className="mt-2">
                                Selected
                              </Badge>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          </Card>
        </div>
      </div>
    </div>
  );
}

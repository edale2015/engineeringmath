import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter } from 'wouter';

// Pages
import KingdomMap from '@/pages/KingdomMap';
import DollStudio from '@/pages/DollStudio';
import EquationNotebook from '@/pages/EquationNotebook';
import NotFound from '@/pages/not-found';

// Projects
import SpringShot from '@/pages/projects/SpringShot';
import CandyTower from '@/pages/projects/CandyTower';
import BeamBridge from '@/pages/projects/BeamBridge';
import SuspensionBridge from '@/pages/projects/SuspensionBridge';
import Sailboat from '@/pages/projects/Sailboat';
import Submarine from '@/pages/projects/Submarine';
import Blimp from '@/pages/projects/Blimp';
import Airplane from '@/pages/projects/Airplane';
import Helicopter from '@/pages/projects/Helicopter';
import Quadcopter from '@/pages/projects/Quadcopter';
import Rocket from '@/pages/projects/Rocket';
import LaunchController from '@/pages/projects/LaunchController';
import Catapults from '@/pages/projects/Catapults';
import HydraulicArm from '@/pages/projects/HydraulicArm';
import WaterTurbine from '@/pages/projects/WaterTurbine';
import GearTrain from '@/pages/projects/GearTrain';
import PendulumClock from '@/pages/projects/PendulumClock';
import Crane from '@/pages/projects/Crane';
import RubeGoldberg from '@/pages/projects/RubeGoldberg';

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={KingdomMap} />
      <Route path="/doll-studio" component={DollStudio} />
      <Route path="/equations" component={EquationNotebook} />
      
      {/* Projects */}
      <Route path="/projects/spring-shot" component={SpringShot} />
      <Route path="/projects/candy-tower" component={CandyTower} />
      <Route path="/projects/beam-bridge" component={BeamBridge} />
      <Route path="/projects/suspension-bridge" component={SuspensionBridge} />
      <Route path="/projects/sailboat" component={Sailboat} />
      <Route path="/projects/submarine" component={Submarine} />
      <Route path="/projects/blimp" component={Blimp} />
      <Route path="/projects/airplane" component={Airplane} />
      <Route path="/projects/helicopter" component={Helicopter} />
      <Route path="/projects/quadcopter" component={Quadcopter} />
      <Route path="/projects/rocket" component={Rocket} />
      <Route path="/projects/launch-controller" component={LaunchController} />
      <Route path="/projects/catapults" component={Catapults} />
      <Route path="/projects/hydraulic-arm" component={HydraulicArm} />
      <Route path="/projects/water-turbine" component={WaterTurbine} />
      <Route path="/projects/gear-train" component={GearTrain} />
      <Route path="/projects/pendulum-clock" component={PendulumClock} />
      <Route path="/projects/crane" component={Crane} />
      <Route path="/projects/rube-goldberg" component={RubeGoldberg} />
      
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;

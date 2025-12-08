import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import CharacterCreator from "@/pages/CharacterCreator";
import CharacterSelect from "@/pages/CharacterSelect";
import CharacterSheet from "@/pages/CharacterSheet";
import GameTable from "@/pages/GameTable";
import SoloPlay from "@/pages/SoloPlay";
import EchoingThreshold from "@/pages/EchoingThreshold";
import TradeSkills from "@/pages/TradeSkills";
import TradeExplore from "@/pages/TradeExplore";
import Auth from "@/pages/Auth";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/auth" component={Auth} />
      <Route path="/characters" component={CharacterSelect} />
      <Route path="/characters/:id/edit" component={CharacterSheet} />
      <Route path="/create-character" component={CharacterCreator} />
      <Route path="/game" component={GameTable} />
      <Route path="/solo/:id" component={SoloPlay} />
      <Route path="/threshold/:id" component={EchoingThreshold} />
      <Route path="/trade/:id" component={TradeSkills} />
      <Route path="/trade/:id/explore/:regionSlug" component={TradeExplore} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;

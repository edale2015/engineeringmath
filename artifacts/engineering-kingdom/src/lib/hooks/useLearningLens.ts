import { useAppState } from '@/lib/stateStore';

/** Returns the current learning lens for the active doll. */
export function useLearningLens(): 'picture' | 'builder' | 'engineer' {
  const [state] = useAppState();
  return state.dolls[state.activeDollIndex]?.learningLens ?? 'builder';
}

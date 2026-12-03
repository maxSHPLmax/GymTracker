import { router, useLocalSearchParams } from 'expo-router';

import { ExerciseProgressView } from '@/history/exercise-progress-view';

export default function ExerciseProgressScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseProgressView exerciseId={id} onBack={() => (router.canGoBack() ? router.back() : router.replace('/progress'))} />;
}

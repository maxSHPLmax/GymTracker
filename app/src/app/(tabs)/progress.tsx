import { router } from 'expo-router';

import { ProgressView } from '@/history/progress-view';

export default function ProgressScreen() {
  return <ProgressView onOpenExercise={(id) => router.push({ pathname: '/exercise-progress', params: { id } })} />;
}

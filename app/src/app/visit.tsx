import { router, useLocalSearchParams } from 'expo-router';

import { VisitView } from '@/history/visit-view';

export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VisitView
      workoutId={id}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/history'))}
      onOpenWorkout={(workoutId) => router.push({ pathname: '/workout', params: { id: workoutId } })}
    />
  );
}

import { router, useLocalSearchParams } from 'expo-router';

import { withLanguage } from '@/i18n';
import { VisitView } from '@/history/visit-view';

function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VisitView
      workoutId={id}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/history'))}
      onOpenWorkout={(workoutId) => router.push({ pathname: '/workout', params: { id: workoutId } })}
    />
  );
}

export default withLanguage(VisitScreen);

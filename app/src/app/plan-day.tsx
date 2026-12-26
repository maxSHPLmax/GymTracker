import { router, useLocalSearchParams } from 'expo-router';

import { withLanguage } from '@/i18n';
import { Weekday } from '@/plan/plan';
import { PlanDayView } from '@/plan/plan-day-view';

function PlanDayScreen() {
  const { weekday } = useLocalSearchParams<{ weekday: string }>();
  const day = Math.min(7, Math.max(1, Number(weekday) || 1)) as Weekday;
  return (
    <PlanDayView
      weekday={day}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/plan'))}
      onAddExercise={() => router.push({ pathname: '/add-exercise', params: { weekday: String(day) } })}
    />
  );
}

export default withLanguage(PlanDayScreen);

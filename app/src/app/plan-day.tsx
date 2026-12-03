import { router, useLocalSearchParams } from 'expo-router';

import { Weekday } from '@/plan/plan';
import { PlanDayView } from '@/plan/plan-day-view';

export default function PlanDayScreen() {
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

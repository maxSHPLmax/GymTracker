import { router } from 'expo-router';

import { PlanView } from '@/plan/plan-view';

export default function PlanScreen() {
  return <PlanView onOpenDay={(weekday) => router.push({ pathname: '/plan-day', params: { weekday: String(weekday) } })} />;
}

import { router } from 'expo-router';

import { withLanguage } from '@/i18n';
import { PlanView } from '@/plan/plan-view';

function PlanScreen() {
  return <PlanView onOpenDay={(weekday) => router.push({ pathname: '/plan-day', params: { weekday: String(weekday) } })} />;
}

export default withLanguage(PlanScreen);

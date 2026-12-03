import { router } from 'expo-router';

import { HistoryView } from '@/history/history-view';

export default function HistoryScreen() {
  return <HistoryView onOpenVisit={(id) => router.push({ pathname: '/visit', params: { id } })} />;
}

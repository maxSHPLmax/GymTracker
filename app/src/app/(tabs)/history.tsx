import { router } from 'expo-router';

import { withLanguage } from '@/i18n';
import { HistoryView } from '@/history/history-view';

function HistoryScreen() {
  return <HistoryView onOpenVisit={(id) => router.push({ pathname: '/visit', params: { id } })} />;
}

export default withLanguage(HistoryScreen);

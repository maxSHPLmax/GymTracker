import { router } from 'expo-router';

import { AccountView } from '@/sync/account-view';

export default function AccountScreen() {
  return <AccountView onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

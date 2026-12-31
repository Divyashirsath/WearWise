import { router } from 'expo-router';

/** After a refresh or a deep link there is no history, so go home instead. */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

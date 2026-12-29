import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TabBar } from '../components/tab-bar';
import { DialogHost } from '../components/dialog-host';
import { AuthProvider, useAuth } from '../../lib/auth';
import { useAppTheme } from '../../lib/use-app-theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/**
 * Keeps unauthenticated visitors on /login. Rendering this as a redirect rather
 * than an early `return` matters: returning early would unmount the navigator
 * and lose the current route once the session resolves.
 */
function Gate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const onLoginRoute = segments[0] === 'login';

  useEffect(() => {
    if (loading) return;
    const open = ['reset-password', 'privacy'].includes(segments[0] ?? '');
    if (!session && !onLoginRoute && !open) router.replace('/login');
    if (session && onLoginRoute) router.replace('/');
  }, [loading, session, onLoginRoute, router, segments]);

  return (
    <>
      {loading ? <Booting /> : null}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: useAppTheme().bg },
        }}
      />
      <TabBar />
      <DialogHost />
    </>
  );
}

function Booting() {
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: useAppTheme().bg,
        zIndex: 10,
      }}
    >
      <ActivityIndicator size="large" color={useAppTheme().ink} />
    </View>
  );
}

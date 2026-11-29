import { useEffect } from 'react'
import type { ErrorBoundaryProps } from 'expo-router'
import { Stack } from 'expo-router'
import { router } from '../lib/nav'
import { StatusBar } from 'expo-status-bar'
import { useFonts } from 'expo-font'
import { ActivityIndicator, Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { startFeedback } from '../lib/feedback'
import { startSpeech } from '../lib/speech'
import { SessionProvider, useSession } from '../state/session'
import { CURSIVE_FONT } from '../state/script'
import { Button, colors, styles } from '../components/ui'
import { identify, reportCrash, startCrashReporting, wrapRoot } from '../lib/crashes'
import { watchScans } from '../lib/scans'
import { sendStudyLogInBackground } from '../lib/study-log'
import { sendResultsOnChange } from '../lib/results'
import { NavigationUsage, startUsage } from '../lib/usage'

startCrashReporting()
function Navigator() {
  const { ready, session } = useSession()
  // Usage (lib/usage.ts) is kept for the account signed in; set while drawing, so the first screen
  // change, recorded by NavigationUsage's effect (which runs before this one's), has it.
  startUsage(session?.user.id ?? null)
  useEffect(() => identify(session?.user.id ?? null), [session?.user.id])
  // Photos of pages not read yet are read again now and whenever Mila comes back (lib/scans.ts).
  useEffect(() => (session ? watchScans(session) : undefined), [session])
  // Study and reading events waiting on the phone are sent whenever Mila goes to the background,
  // as well as when Study or the reader opens and closes.
  useEffect(() => (session ? sendStudyLogInBackground(session.user.id, session.token) : undefined), [session])
  // Study answers not yet on the server go as soon as they can (lib/results.ts).
  useEffect(() => (session ? sendResultsOnChange(session.user.id, session.token) : undefined), [session])
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.paper }}><ActivityIndicator color={colors.green} /></View>
  return <><StatusBar style="dark" /><NavigationUsage /><Stack screenOptions={{ headerTintColor: colors.ink, headerStyle: { backgroundColor: colors.paper }, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: colors.paper }, orientation: 'portrait_up' }}>
    {/* Home is the tree with Read and Study; everything else opens from it. */}
    <Stack.Screen name="index" options={{ headerShown: false, title: 'Home' }} />
    <Stack.Screen name="library" options={{ title: 'Library' }} />
    <Stack.Screen name="vocabulary" options={{ title: 'Your words' }} />
    <Stack.Screen name="account" options={{ title: 'Account' }} />
    <Stack.Screen name="login" options={{ title: 'Sign in' }} />
    <Stack.Screen name="signup" options={{ title: 'Create account' }} />
    <Stack.Screen name="camera" options={{ title: 'Read a page' }} />
    {/* The reader also turns sideways, for a book held in landscape or longer lines; every other
        screen stays upright. (app.json allows landscape for the app as a whole.) It draws its own
        one-row header (READ-6); the swipe back from the edge is the stack's, as on every screen. */}
    <Stack.Screen name="reader" options={{ title: 'Reader', headerShown: false, orientation: 'default' }} />
    <Stack.Screen name="compose" options={{ title: 'Read Hebrew text' }} />
    <Stack.Screen name="practice" options={{ title: 'Study' }} />
    <Stack.Screen name="word" options={{ title: 'Word' }} />
    <Stack.Screen name="table" options={{ title: 'All forms' }} />
    <Stack.Screen name="root" options={{ title: 'Root' }} />
    <Stack.Screen name="import" options={{ title: 'Import changes' }} />
    <Stack.Screen name="insights" options={{ title: 'Learning Insights' }} />
  </Stack></>
}
// A screen that throws while drawing shows this instead of closing the app, and the error is
// reported. Try again draws the screen again; Home leaves it.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportCrash(error), [error])
  return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.paper }}>
    <Text style={styles.heading}>Something went wrong on this screen.</Text>
    <Text style={styles.copy}>It has been reported. You can try again, or go back Home; your words and passages are safe.</Text>
    <Button title="Try again" onPress={() => { void retry() }} />
    <Button secondary title="Home" onPress={() => { router.replace('/') }} />
  </View>
}
function RootLayout() {
  useEffect(() => { void startFeedback(); void startSpeech() }, [])
  // The cursive Hebrew font, for when it is chosen in Account; nothing waits for it.
  useFonts({ [CURSIVE_FONT]: require('../../assets/fonts/GveretLevin-Regular.ttf') })
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><SessionProvider><Navigator /></SessionProvider></SafeAreaProvider></GestureHandlerRootView>
}
export default wrapRoot(RootLayout)

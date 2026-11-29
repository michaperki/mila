import { type ComponentProps, createContext, type ReactNode, useContext, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { feel } from '../lib/feedback'
import { DURATION, settle } from '../lib/motion'
import { router } from '../lib/nav'
import { useViewport, ViewportContext } from './Seen'
import Ionicons from '@expo/vector-icons/Ionicons'
// Taken from the bonsai on Home: warm paper, bark-dark ink, moss green. Calm, with no bright accents.
export const colors = { paper: '#F7F1E6', ink: '#2A2520', muted: '#776B5F', green: '#3D6B45', lime: '#E5EBCF', line: '#E6DCCB', white: '#FFFCF6', red: '#A52D35' }
// The colours a screen is drawn in (2026-11-29): `colors` as above, or the Reader's night
// palette, the same warm paper and moss turned down. `white` is a page or sheet's surface and
// `paper` what is behind it; `band` the selected sentence's tint on a page; `errorBg` behind an
// error. Every screen but the Reader is drawn in `light`, the context's default.
export type Palette = typeof colors & { band: string; errorBg: string; dark: boolean }
export const light: Palette = { ...colors, band: '#F3EFE2', errorBg: '#FBE7E6', dark: false }
export const night: Palette = { paper: '#15120E', ink: '#ECE4D6', muted: '#A89A88', green: '#A3C9A8', lime: '#3B4A33', line: '#3A332B', white: '#1F1B16', red: '#EE9A9E', band: '#2D2820', errorBg: '#3B2325', dark: true }
export const PaletteContext = createContext<Palette>(light)
export const usePalette = () => useContext(PaletteContext)
// Styles made from a palette, made once for each: `const useThing = themed(c => StyleSheet.create(…))`.
export function themed<T>(make: (c: Palette) => T) {
  const made = new Map<Palette, T>()
  return () => {
    const c = usePalette()
    let value = made.get(c)
    if (!value) { value = make(c); made.set(c, value) }
    return value
  }
}
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper }, content: { padding: 22, gap: 20, paddingBottom: 36 },
  title: { fontSize: 32, lineHeight: 39, fontWeight: '700', color: colors.ink },
  heading: { fontSize: 21, fontWeight: '600', color: colors.ink },
  copy: { fontSize: 16, lineHeight: 25, color: colors.muted },
  eyebrow: { color: colors.green, fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  card: { padding: 20, gap: 14, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap' },
  input: { minHeight: 52, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, fontSize: 17, color: colors.ink, backgroundColor: colors.white },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 7 },
  hebrew: { fontSize: 25, lineHeight: 39, textAlign: 'right', writingDirection: 'rtl', color: colors.ink },
})
// A screen. `onRefresh` adds pull to refresh, and its spinner shows only for a pull the learner
// made: never for the refresh a screen does by itself on each visit, which is silent. (On iOS a
// refresh control set spinning from code adds a second spinner above the screen's own and can
// leave the page pushed down.)
export function Page({ children, onRefresh }: { children: ReactNode; onRefresh?: () => Promise<unknown> }) {
  const [pulling, setPulling] = useState(false)
  const pull = () => { setPulling(true); void onRefresh?.().catch(() => {}).finally(() => setPulling(false)) }
  // What part of the page is in view, for the panels in it that record being seen (Seen.tsx).
  const { viewport, onScroll, onLayout } = useViewport()
  return <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" onScroll={onScroll} onLayout={onLayout} scrollEventThrottle={250}
    refreshControl={onRefresh ? <RefreshControl refreshing={pulling} tintColor={colors.green} onRefresh={pull} /> : undefined}><ViewportContext.Provider value={viewport}>{children}</ViewportContext.Provider></ScrollView>
}
// The one loading state, for a screen that has nothing yet to show. Once something is shown,
// refreshing it keeps it in place instead.
export function Loading() {
  return <View accessibilityLabel="Loading" style={{ paddingVertical: 48, alignItems: 'center' }}><ActivityIndicator color={colors.green} /></View>
}
const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
// A Pressable that presses down a little under the finger and comes back up, with a light tap
// (`moment`, or none). Every button in the app is one of these.
export function Pressy({ moment = 'press', onPressIn, onPressOut, style, depth = 0.97, ...props }: Omit<ComponentProps<typeof Pressable>, 'style'> & { moment?: 'press' | 'tick' | 'select' | 'shutter' | null; style?: StyleProp<ViewStyle>; depth?: number }) {
  const scale = useSharedValue(1)
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  return <AnimatedPressable {...props}
    onPressIn={(event: GestureResponderEvent) => { scale.set(settle(depth, DURATION.press)); if (moment) feel(moment); onPressIn?.(event) }}
    onPressOut={(event: GestureResponderEvent) => { scale.set(settle(1, DURATION.press)); onPressOut?.(event) }}
    style={[style, pressed]} />
}
// `detail` is an optional second line under the title (e.g. "3 days" on a grading button).
export function Button({ title, detail, onPress, disabled, secondary, busy, style, moment }: { title: string; detail?: string; onPress: () => void; disabled?: boolean; secondary?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>; moment?: 'press' | 'tick' | 'select' | null }) {
  const colors = usePalette()
  return <Pressy accessibilityRole="button" accessibilityLabel={detail ? `${title}, ${detail}` : undefined} accessibilityState={{ disabled: !!disabled || !!busy }} onPress={onPress} disabled={disabled || busy} moment={moment}
    style={[{ minHeight: 50, paddingHorizontal: 20, paddingVertical: detail ? 8 : 13, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: secondary ? colors.lime : colors.green, opacity: disabled || busy ? 0.5 : 1 }, style]}>
    {busy ? <ActivityIndicator color={secondary ? colors.green : colors.white} /> : <>
      <Text style={{ fontSize: 16, fontWeight: '600', color: secondary ? colors.green : colors.white }}>{title}</Text>
      {!!detail && <Text numberOfLines={1} style={{ fontSize: 12, color: secondary ? colors.green : colors.white, opacity: 0.8 }}>{detail}</Text>}
    </>}
  </Pressy>
}
export function ErrorNotice({ message }: { message?: string | null }) {
  const colors = usePalette()
  return message ? <Text accessibilityRole="alert" style={{ padding: 14, borderRadius: 12, backgroundColor: colors.errorBg, color: colors.red, lineHeight: 23 }}>{message}</Text> : null
}
export function AccountGate() {
  return <View style={styles.card}><Text style={styles.heading}>Your Hebrew, everywhere</Text><Text style={styles.copy}>Sign in to use camera translation and access your saved passages and vocabulary.</Text><Button title="Sign in" onPress={() => router.push('/login')} /><Button secondary title="Create account" onPress={() => router.push('/signup')} /></View>
}
// Small toolbar toggle, e.g. "Vowels" / "English" in the reader.
export function Pill({ label, icon, leading, active, onPress, accessibilityLabel }: { label?: string; icon?: React.ComponentProps<typeof Ionicons>['name']; leading?: ReactNode; active?: boolean; onPress: () => void; accessibilityLabel?: string }) {
  const colors = usePalette()
  return <Pressy moment="tick" depth={0.94} accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ selected: !!active }} onPress={onPress} hitSlop={6}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: active ? colors.green : colors.line, backgroundColor: active ? colors.lime : colors.white }}>
    {leading}{icon && <Ionicons name={icon} size={16} color={colors.green} />}{label && <Text style={{ fontSize: 14, fontWeight: '600', color: colors.green }}>{label}</Text>}
  </Pressy>
}
// Quiet, low-emphasis action (e.g. Sign out).
export function TextButton({ title, onPress, color }: { title: string; onPress: () => void; color?: string }) {
  const colors = usePalette()
  color ??= colors.muted
  return <Pressy moment={null} depth={0.95} accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ alignSelf: 'center', padding: 10 }}><Text style={{ fontSize: 15, fontWeight: '600', color }}>{title}</Text></Pressy>
}

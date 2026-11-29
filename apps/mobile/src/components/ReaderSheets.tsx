import type { ReactNode } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { type Palette, Pressy, TextButton, themed, usePalette } from './ui'
import { setRate, setVoice, speak, useSpeech, type Voice, VOICES } from '../lib/speech'
import { RATES, rateLabel } from '../lib/speech-text'
import type { EnglishMode } from '../lib/prefs'
import { ENGLISH_CHOICES } from '../lib/reader-view'
import { CURSIVE_FONT } from '../state/script'

// Reader settings (Aa, 2026-11-29, READ-6), the one sheet behind the Reader's header so the
// passage has the screen: text size and English first, then how Hebrew is written and how words
// are said, then this passage (keeping it in the library, reporting a problem with it).
function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const sheets = useSheets()
  return <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
    <Pressable style={sheets.scrim} accessibilityLabel={`Close ${title}`} onPress={onClose}>
      <Pressable style={[sheets.sheet, { paddingBottom: 12 + insets.bottom, maxHeight: height - insets.top - 24 }]} onPress={() => {}}>
        <Text style={sheets.heading}>{title}</Text>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }} alwaysBounceVertical={false}>{children}</ScrollView>
        <TextButton title="Done" onPress={onClose} />
      </Pressable>
    </Pressable>
  </Modal>
}

function Row({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  const sheets = useSheets()
  return <View style={sheets.row}>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={sheets.title}>{title}</Text>
      {!!detail && <Text style={sheets.detail}>{detail}</Text>}
    </View>
    {children}
  </View>
}

function Chip({ label, on, onPress, hebrew }: { label: string; on: boolean; onPress: () => void; hebrew?: boolean }) {
  const sheets = useSheets()
  return <Pressy moment="tick" depth={0.94} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} hitSlop={4}
    style={[sheets.chip, on && sheets.chipOn]}>
    <Text style={[sheets.chipLabel, hebrew && { fontFamily: CURSIVE_FONT, fontWeight: 'normal', fontSize: 17 }]}>{label}</Text>
  </Pressy>
}

// `pick`: each change, for usage (lib/usage.ts), by the names the toolbar used before (english,
// cursive, vowels, text size, say on tap, voice, speed, save passage, remove from library).
export function ReaderSettings({ open, onClose, pick, english, setEnglish, cursive, setCursive, vowelled, vowels, setVowels, size, sizes, resize, sayOnTap, setSayOnTap, token, saved, busy, onSave, onRemove, onReport }: {
  open: boolean; onClose: () => void; pick: (option: string, fields?: Record<string, unknown>) => void
  english: EnglishMode; setEnglish: (value: EnglishMode) => void
  cursive: boolean; setCursive: (value: boolean) => void; vowelled: boolean; vowels: boolean; setVowels: (value: boolean) => void
  size: number; sizes: number[]; resize: (step: 1 | -1) => void; sayOnTap: boolean; setSayOnTap: (value: boolean) => void; token?: string | null
  saved: boolean; busy: boolean; onSave: () => void; onRemove: () => void; onReport: () => void
}) {
  const { voice, rate } = useSpeech()
  const colors = usePalette()
  const sheets = useSheets()
  const chooseVoice = (id: Voice) => { pick('voice', { value: id }); setVoice(id); void speak('שלום, מה שלומך?', token, `sample-${id}`) }
  const percent = Math.round(size * 100)
  return <Sheet open={open} onClose={onClose} title="Reader settings">
    <Row title="Text size" detail={`${percent}%`}>
      <View style={sheets.sizes}>
        <Pressy moment="tick" depth={0.94} accessibilityRole="button" accessibilityLabel={`Smaller text, now ${percent}%`} disabled={size === sizes[0]} onPress={() => { pick('text size', { value: 'smaller' }); resize(-1) }} hitSlop={6} style={[sheets.size, size === sizes[0] && { opacity: 0.35 }]}><Text style={sheets.sizeLabel}>A−</Text></Pressy>
        <View style={sheets.rule} />
        <Pressy moment="tick" depth={0.94} accessibilityRole="button" accessibilityLabel={`Larger text, now ${percent}%`} disabled={size === sizes[sizes.length - 1]} onPress={() => { pick('text size', { value: 'larger' }); resize(1) }} hitSlop={6} style={[sheets.size, size === sizes[sizes.length - 1] && { opacity: 0.35 }]}><Text style={sheets.sizeLabel}>A+</Text></Pressy>
      </View>
    </Row>
    <View style={{ gap: 8 }}>
      <Text style={sheets.title}>English</Text>
      <View accessibilityRole="radiogroup" style={sheets.segments}>
        {ENGLISH_CHOICES.map(choice => <Pressy key={choice.value} moment="tick" depth={0.96} accessibilityRole="radio" accessibilityState={{ checked: english === choice.value }} accessibilityLabel={`English ${choice.label}`}
          onPress={() => { if (english !== choice.value) { pick('english', { value: choice.value }); setEnglish(choice.value) } }} style={[sheets.segment, english === choice.value && sheets.segmentOn]}>
          <Text style={[sheets.segmentLabel, english === choice.value && { color: colors.ink }]}>{choice.label}</Text>
        </Pressy>)}
      </View>
      <Text style={sheets.detail}>{english === 'tap' ? 'Under the sentence you tap.' : english === 'all' ? 'Under every sentence.' : 'No English under the passage; a tapped word still has its meaning.'}</Text>
    </View>

    <Text style={sheets.section}>Script</Text>
    <Row title="Hebrew written in">
      <View style={[sheets.chips]}>
        <Chip label="Print" on={!cursive} onPress={() => { pick('cursive', { value: 'print' }); setCursive(false) }} />
        <Chip label="כתב יד" hebrew on={cursive} onPress={() => { pick('cursive', { value: 'cursive' }); setCursive(true) }} />
      </View>
    </Row>
    {vowelled && !cursive && <Row title="Vowel marks" detail="This passage is vowelled.">
      <Switch value={vowels} onValueChange={value => { pick('vowels', { value: value ? 'on' : 'off' }); setVowels(value) }} trackColor={{ true: colors.green, false: colors.line }} accessibilityLabel="Vowel marks" />
    </Row>}

    <Text style={sheets.section}>Pronunciation</Text>
    <Row title="Say a word when you tap it" detail="As it is said in its sentence. The speaker beside the word plays it again.">
      <Switch value={sayOnTap} onValueChange={value => { pick('say on tap', { value }); setSayOnTap(value) }} trackColor={{ true: colors.green, false: colors.line }} accessibilityLabel="Say a word when you tap it" />
    </Row>
    <Row title="Voice" detail="Everywhere in Mila.">
      <View style={sheets.chips}>{VOICES.map(option => <Chip key={option.id} label={option.name} on={voice === option.id} onPress={() => chooseVoice(option.id)} />)}</View>
    </Row>
    <Row title="Speed">
      <View style={sheets.chips}>{RATES.map(value => <Chip key={value} label={rateLabel(value)} on={rate === value} onPress={() => { pick('speed', { value }); setRate(value) }} />)}</View>
    </Row>

    <Text style={sheets.section}>This passage</Text>
    <Row title={saved ? 'In your library' : 'Not in your library'} detail={saved ? 'Kept with your saved passages, to read again from the Library.' : 'Keep it to read again from the Library.'}>
      {busy ? <ActivityIndicator color={colors.green} />
        : saved ? <Pressy moment="tick" accessibilityRole="button" onPress={onRemove} style={sheets.action}><Ionicons name="trash-outline" size={16} color={colors.red} /><Text style={[sheets.actionLabel, { color: colors.red }]}>Remove</Text></Pressy>
        : <Pressy moment="tick" accessibilityRole="button" onPress={onSave} style={sheets.action}><Ionicons name="bookmark-outline" size={16} color={colors.green} /><Text style={sheets.actionLabel}>Save</Text></Pressy>}
    </Row>
    <Row title="Something wrong here?" detail="A note with what Mila read and its English.">
      <Pressy moment="tick" accessibilityRole="button" accessibilityLabel="Report a problem" onPress={onReport} style={sheets.action}><Ionicons name="flag-outline" size={16} color={colors.green} /><Text style={sheets.actionLabel}>Report</Text></Pressy>
    </Row>
  </Sheet>
}

const useSheets = themed((colors: Palette) => StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.dark ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.25)' },
  sheet: { gap: 12, paddingHorizontal: 18, paddingTop: 18, backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: colors.dark ? 1 : 0, borderColor: colors.line },
  heading: { fontSize: 21, fontWeight: '600', color: colors.ink },
  section: { fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: colors.muted, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  detail: { fontSize: 13, lineHeight: 19, color: colors.muted },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, justifyContent: 'center' },
  chipOn: { borderColor: colors.green, backgroundColor: colors.lime },
  chipLabel: { fontSize: 14, fontWeight: '600', color: colors.green },
  // English: three choices side by side, the one in use filled.
  segments: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 14, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  segment: { flex: 1, minHeight: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.lime, borderWidth: 1, borderColor: colors.green },
  segmentLabel: { fontSize: 15, fontWeight: '600', color: colors.green },
  sizes: { flexDirection: 'row', alignItems: 'center', minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line },
  size: { paddingHorizontal: 16, height: 40, justifyContent: 'center' },
  sizeLabel: { fontSize: 16, fontWeight: '700', color: colors.green },
  rule: { width: 1, height: 18, backgroundColor: colors.line },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.line },
  actionLabel: { fontSize: 14, fontWeight: '600', color: colors.green },
}))

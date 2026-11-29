import type { ReactNode } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, Pressy, styles, TextButton } from './ui'
import { setRate, setVoice, speak, useSpeech, type Voice, VOICES } from '../lib/speech'
import { RATES, rateLabel } from '../lib/speech-text'
import { CURSIVE_FONT } from '../state/script'

// The reader's secondary sheets (2026-11-29), so the passage has the screen: Reader settings
// (the ⚙: how Hebrew is written, its size, and how words are said) and the passage's own menu (⋯:
// keeping it in the library or taking it out).
function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable style={sheets.scrim} accessibilityLabel={`Close ${title}`} onPress={onClose}>
      <Pressable style={[sheets.sheet, { paddingBottom: 18 + insets.bottom }]} onPress={() => {}}>
        <Text style={styles.heading}>{title}</Text>
        {children}
        <TextButton title="Done" onPress={onClose} />
      </Pressable>
    </Pressable>
  </Modal>
}

function Row({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return <View style={[styles.row, { justifyContent: 'space-between', flexWrap: 'nowrap', gap: 12 }]}>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={sheets.title}>{title}</Text>
      {!!detail && <Text style={[styles.copy, { fontSize: 13 }]}>{detail}</Text>}
    </View>
    {children}
  </View>
}

function Chip({ label, on, onPress, hebrew }: { label: string; on: boolean; onPress: () => void; hebrew?: boolean }) {
  return <Pressy moment="tick" depth={0.94} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} hitSlop={4}
    style={[sheets.chip, on && sheets.chipOn]}>
    <Text style={[sheets.chipLabel, hebrew && { fontFamily: CURSIVE_FONT, fontWeight: 'normal', fontSize: 17 }]}>{label}</Text>
  </Pressy>
}

// `pick`: each change, for usage (lib/usage.ts), by the name the toolbar used.
export function ReaderSettings({ open, onClose, pick, cursive, setCursive, vowelled, vowels, setVowels, size, sizes, resize, sayOnTap, setSayOnTap, token }: {
  open: boolean; onClose: () => void; pick: (option: string, fields?: Record<string, unknown>) => void
  cursive: boolean; setCursive: (value: boolean) => void; vowelled: boolean; vowels: boolean; setVowels: (value: boolean) => void
  size: number; sizes: number[]; resize: (step: 1 | -1) => void; sayOnTap: boolean; setSayOnTap: (value: boolean) => void; token?: string | null
}) {
  const { voice, rate } = useSpeech()
  const chooseVoice = (id: Voice) => { pick('voice', { value: id }); setVoice(id); void speak('שלום, מה שלומך?', token, `sample-${id}`) }
  return <Sheet open={open} onClose={onClose} title="Reader settings">
    <Text style={sheets.section}>Script</Text>
    <Row title="Hebrew written in">
      <View style={[styles.row, { gap: 6 }]}>
        <Chip label="Print" on={!cursive} onPress={() => { pick('cursive', { value: 'print' }); setCursive(false) }} />
        <Chip label="כתב יד" hebrew on={cursive} onPress={() => { pick('cursive', { value: 'cursive' }); setCursive(true) }} />
      </View>
    </Row>
    {vowelled && !cursive && <Row title="Vowel marks" detail="This passage is vowelled.">
      <Switch value={vowels} onValueChange={value => { pick('vowels', { value: value ? 'on' : 'off' }); setVowels(value) }} trackColor={{ true: colors.green }} accessibilityLabel="Vowel marks" />
    </Row>}
    <Row title="Text size" detail={`${Math.round(size * 100)}%`}>
      <View style={sheets.sizes}>
        <Pressy moment="tick" depth={0.94} accessibilityRole="button" accessibilityLabel={`Smaller text, now ${Math.round(size * 100)}%`} disabled={size === sizes[0]} onPress={() => { pick('text size', { value: 'smaller' }); resize(-1) }} hitSlop={6} style={sheets.size}><Text style={sheets.sizeLabel}>A−</Text></Pressy>
        <View style={sheets.rule} />
        <Pressy moment="tick" depth={0.94} accessibilityRole="button" accessibilityLabel={`Larger text, now ${Math.round(size * 100)}%`} disabled={size === sizes[sizes.length - 1]} onPress={() => { pick('text size', { value: 'larger' }); resize(1) }} hitSlop={6} style={sheets.size}><Text style={sheets.sizeLabel}>A+</Text></Pressy>
      </View>
    </Row>
    <Text style={sheets.section}>Pronunciation</Text>
    <Row title="Say a word when you tap it" detail="As it is said in its sentence. The speaker beside the word plays it again.">
      <Switch value={sayOnTap} onValueChange={value => { pick('say on tap', { value }); setSayOnTap(value) }} trackColor={{ true: colors.green }} accessibilityLabel="Say a word when you tap it" />
    </Row>
    <Row title="Voice" detail="Everywhere in Mila.">
      <View style={[styles.row, { gap: 6 }]}>{VOICES.map(option => <Chip key={option.id} label={option.name} on={voice === option.id} onPress={() => chooseVoice(option.id)} />)}</View>
    </Row>
    <Row title="Speed">
      <View style={[styles.row, { gap: 6 }]}>{RATES.map(value => <Chip key={value} label={rateLabel(value)} on={rate === value} onPress={() => { pick('speed', { value }); setRate(value) }} />)}</View>
    </Row>
  </Sheet>
}

export function PassageMenu({ open, onClose, saved, busy, onSave, onRemove }: { open: boolean; onClose: () => void; saved: boolean; busy: boolean; onSave: () => void; onRemove: () => void }) {
  return <Sheet open={open} onClose={onClose} title="This passage">
    <Row title={saved ? 'In your library' : 'Not in your library'} detail={saved ? 'Kept with your saved passages, to read again from the Library.' : 'Keep it to read again from the Library.'}>
      {busy ? <ActivityIndicator color={colors.green} />
        : saved ? <Pressy moment="tick" accessibilityRole="button" onPress={onRemove} style={sheets.action}><Ionicons name="trash-outline" size={16} color={colors.red} /><Text style={[sheets.actionLabel, { color: colors.red }]}>Remove</Text></Pressy>
        : <Pressy moment="tick" accessibilityRole="button" onPress={onSave} style={sheets.action}><Ionicons name="bookmark-outline" size={16} color={colors.green} /><Text style={sheets.actionLabel}>Save</Text></Pressy>}
    </Row>
  </Sheet>
}

const sheets = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.25)' },
  sheet: { gap: 14, padding: 18, backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  section: { fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: colors.muted, marginTop: 4 },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  chip: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, justifyContent: 'center' },
  chipOn: { borderColor: colors.green, backgroundColor: colors.lime },
  chipLabel: { fontSize: 14, fontWeight: '600', color: colors.green },
  sizes: { flexDirection: 'row', alignItems: 'center', minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line },
  size: { paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  sizeLabel: { fontSize: 15, fontWeight: '700', color: colors.green },
  rule: { width: 1, height: 18, backgroundColor: colors.line },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line },
  actionLabel: { fontSize: 14, fontWeight: '600', color: colors.green },
})

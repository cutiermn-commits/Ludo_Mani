import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AVATAR_VIEW } from '@/domain/fit/avatarBody';
import { nudgeFit, toggleWorn } from '@/domain/fit/place';
import { pickReaction, type Cue } from '@/domain/reactions';
import type { Category, ClothingItem } from '@/domain/types';
import { useApp, useTodayWeather } from '@/features/app/AppState';
import { newId } from '@/features/app/dates';
import { TryOnPhoto } from '@/features/fit/TryOnPhoto';
import { Avatar } from '@/features/me/Avatar';
import { Lively, type LivelyHandle } from '@/features/me/Lively';
import { WeatherLine } from '@/features/today/WeatherStrip';
import { ItemTile, itemIcon, useItemName } from '@/features/wardrobe/visuals';
import type { TKey } from '@/i18n';
import { Button, Chip, Row, T } from '@/ui/components';
import { DropIn } from '@/ui/motion';
import { radius, space } from '@/ui/theme';
import { useTheme } from '@/ui/useTheme';

/** The drawer's tabs, top to toe. */
const ROWS: Category[] = ['top', 'bottom', 'dress', 'outerwear', 'shoes'];
const STEP = 0.06;
const TILE = 76;

/**
 * "My day" as a fitting room (owner, 2026-11-22, D-069): her avatar or her photo fills the
 * screen; her clothes sit in a drawer at the bottom, one type at a time. Tap a piece to put it
 * on. No suggestions, moods or ratings (D-061).
 */
export default function Today() {
  const { t, profile, items, outfits, saveOutfit, updateItem, updateProfile, today } = useApp();
  const weather = useTodayWeather();
  const nameOf = useItemName();
  const c = useTheme();
  const saved = outfits.find((o) => o.date === today);
  const [worn, setWorn] = useState<string[] | null>(null);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [tab, setTab] = useState<Category | null>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  /** An item in the wash she tried to pick: ask if it's clean now. */
  const [washAsk, setWashAsk] = useState<string | null>(null);
  const lively = useRef<LivelyHandle>(null);
  const lastLine = useRef<string | undefined>(undefined);
  const react = (cue: Cue) => {
    const r = pickReaction(cue, Math.random, lastLine.current);
    lastLine.current = r.say;
    lively.current?.react(r, t(r.say as TKey));
  };
  // A little hello when she opens her mirror.
  useEffect(() => {
    const id = setTimeout(() => {
      const r = pickReaction('hello');
      lively.current?.react(r, t(r.say as TKey));
    }, 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, []);
  if (!profile) return null;

  const wornIds = (worn ?? saved?.itemIds ?? []).filter((id) => items.some((i) => i.id === id));
  const current = wornIds.map((id) => items.find((i) => i.id === id)).filter((i): i is ClothingItem => !!i);
  const photo = profile.useSelfie && profile.selfieUri ? profile.selfieUri : undefined;
  const label = current.length ? t('avatar.wearing', { items: current.map(nameOf).join(', ') }) : t('today.wearingNothing');
  const adjustItem = current.find((i) => i.id === adjusting && i.cutoutUri);
  const tabs = ROWS.filter((cat) => items.some((i) => i.category === cat));
  const shown = tab && tabs.includes(tab) ? tab : tabs[0];

  // The picture fills the stage: as tall as it fits, never wider than the screen.
  const avatarSize = Math.max(200, Math.min(stage.h - 8, ((stage.w - 8) * AVATAR_VIEW.h) / AVATAR_VIEW.w));
  const aspect = profile.photoAspect && profile.photoAspect > 0 ? profile.photoAspect : 0.75;
  const photoW = Math.max(160, Math.min(stage.w - 8, (stage.h - 8) * aspect));

  const choose = (next: string[]) => {
    setWashAsk(null);
    if (next.length === 0) react('clear');
    else if (next.some((id) => !wornIds.includes(id))) react('wear');
    setWorn(next);
    // Her choice for today is kept, so it's still there when she opens the app again.
    void saveOutfit({ id: saved?.id ?? newId(), date: today, itemIds: next, extras: [], source: 'manual' });
  };
  const pick = (item: ClothingItem) => {
    if (item.inLaundry && !wornIds.includes(item.id)) {
      setWashAsk(item.id);
      react('wash');
      return;
    }
    choose(toggleWorn(wornIds, item, items));
  };
  const washItem = items.find((i) => i.id === washAsk);
  const nudge = (item: ClothingItem, delta: { dx?: number; dy?: number; scale?: number }) => void updateItem(item.id, (i) => ({ ...i, fit: nudgeFit(i.fit, delta) }));

  return (
    <View style={[st.screen, { backgroundColor: c.background }]}>
      {/* Top: hello, weather, avatar or photo */}
      <View style={st.top}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="heading">{t('today.hello', { name: profile.nickname })}</T>
          <WeatherLine day={weather} />
        </View>
        <View style={[st.switch, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Seg label={t('today.showAvatar')} icon="🧍" on={!photo} onPress={() => updateProfile({ useSelfie: false })} />
          <Seg label={t('today.showPhoto')} icon="📸" on={!!photo} onPress={() => (profile.selfieUri ? updateProfile({ useSelfie: true }) : router.push('/me'))} />
        </View>
      </View>

      {/* The mirror: the whole space between the top bar and the drawer */}
      <View style={st.stage} onLayout={(e) => setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <View style={[StyleSheet.absoluteFill, st.glass, { backgroundColor: c.surface, borderColor: c.primarySoft }]} pointerEvents="none" />
        {stage.h > 0 && (
          <Lively ref={lively} move={!photo} onTap={() => react('tap')} tapLabel={`${label}. ${t('today.tapMe')}`}>
            {(face, blink) => (
              <DropIn trigger={wornIds.join(',')}>
                {photo ? (
                  <TryOnPhoto uri={photo} aspect={profile.photoAspect} pose={profile.photoPose} outfit={current} width={photoW} label="" />
                ) : (
                  <Avatar look={profile.avatar} outfit={current} size={Math.round(avatarSize)} label="" face={face} blink={blink} />
                )}
              </DropIn>
            )}
          </Lively>
        )}
        {photo && !profile.photoPose && (
          <View style={[st.banner, { backgroundColor: c.surface, borderColor: c.border }]}>
            <T variant="small" center>
              {t('today.photoNoPoints')}
            </T>
          </View>
        )}
      </View>

      {/* Fine-tuning a worn piece (only while she asks for it) */}
      {adjustItem && (
        <View style={[st.panel, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Row wrap style={{ justifyContent: 'center' }}>
            <Chip icon="⬆️" label={t('fit.up')} onPress={() => nudge(adjustItem, { dy: -STEP })} />
            <Chip icon="⬇️" label={t('fit.down')} onPress={() => nudge(adjustItem, { dy: STEP })} />
            <Chip icon="⬅️" label={t('fit.left')} onPress={() => nudge(adjustItem, { dx: -STEP })} />
            <Chip icon="➡️" label={t('fit.right')} onPress={() => nudge(adjustItem, { dx: STEP })} />
            <Chip icon="➖" label={t('fit.smaller')} onPress={() => nudge(adjustItem, { scale: 1 / 1.06 })} />
            <Chip icon="➕" label={t('fit.bigger')} onPress={() => nudge(adjustItem, { scale: 1.06 })} />
            <Chip icon="↺" label={t('fit.reset')} onPress={() => void updateItem(adjustItem.id, (i) => ({ ...i, fit: undefined }))} />
            <Chip icon="✔️" label={t('common.done')} onPress={() => setAdjusting(null)} />
          </Row>
        </View>
      )}

      {washItem && (
        <View style={[st.panel, { backgroundColor: c.surfaceAlt, borderColor: c.border }]}>
          <T center>{t('wardrobe.washSwitch', { name: nameOf(washItem) })} 🫧</T>
          <Row wrap style={{ justifyContent: 'center' }}>
            <Chip
              icon="✨"
              label={t('today.cleanNow')}
              onPress={() => {
                void updateItem(washItem.id, (i) => ({ ...i, inLaundry: false }));
                choose(toggleWorn(wornIds, washItem, items));
              }}
            />
            <Chip icon="✖️" label={t('common.cancel')} onPress={() => setWashAsk(null)} />
          </Row>
        </View>
      )}

      {/* The drawer: her clothes, one type at a time */}
      <View style={[st.drawer, { backgroundColor: c.surface, boxShadow: `0 -6px 18px ${c.dark ? 'rgba(0,0,0,0.45)' : 'rgba(60, 30, 90, 0.12)'}` }]}>
        <View style={[st.handle, { backgroundColor: c.border }]} />
        {items.length === 0 ? (
          <View style={{ gap: space.sm }}>
            <T muted center>
              {t('today.emptyBody')}
            </T>
            <Button icon="👚" label={t('today.chooseFromWardrobe')} onPress={() => router.navigate('/wardrobe')} />
          </View>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.xs, paddingHorizontal: space.xs }}>
              {tabs.map((cat) => (
                <Chip key={cat} label={t(`catPlural.${cat}` as TKey)} selected={cat === shown} onPress={() => setTab(cat)} />
              ))}
              {current.length > 0 && <Chip icon="🧺" label={t('today.takeOff')} onPress={() => choose([])} />}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.md, paddingHorizontal: space.xs, alignItems: 'flex-start' }}>
              {items
                .filter((i) => i.category === shown)
                .map((i) => (
                  <ItemTile key={i.id} item={i} size={TILE} showName={false} selected={wornIds.includes(i.id)} onPress={() => pick(i)} a11yHint={t('today.pickHint')} />
                ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('today.chooseFromWardrobe')}
                onPress={() => router.navigate('/wardrobe')}
                style={[st.more, { width: TILE, height: TILE, borderColor: c.border }]}>
                <Text style={{ fontSize: 24 }}>➕</Text>
              </Pressable>
            </ScrollView>
            {current.some((i) => i.cutoutUri) && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.xs, paddingHorizontal: space.xs, alignItems: 'center' }}>
                <T variant="small" muted>
                  {t('today.adjustShort')}
                </T>
                {current
                  .filter((i) => i.cutoutUri)
                  .map((i) => (
                    <Chip
                      key={i.id}
                      icon={itemIcon(i)}
                      label={i.subcategory ? t(`sub.${i.subcategory}` as TKey) : t(`cat.${i.category}` as TKey)}
                      selected={adjusting === i.id}
                      onPress={() => setAdjusting(adjusting === i.id ? null : i.id)}
                    />
                  ))}
              </ScrollView>
            )}
            {current.some((i) => !i.cutoutUri) && (
              <T variant="small" muted center>
                {t('today.someNotCut')}
              </T>
            )}
          </>
        )}
      </View>
    </View>
  );
}

/** One half of the Avatar / My photo switch. */
function Seg({ label, icon, on, onPress }: { label: string; icon: string; on: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [st.seg, { backgroundColor: on ? c.primary : 'transparent' }, pressed && { opacity: 0.85 }]}>
      <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: '800', fontSize: 14 }}>
        {icon} {label}
      </Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, paddingTop: space.sm, gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg },
  switch: { flexDirection: 'row', borderRadius: radius.pill, borderWidth: 1, padding: 3 },
  seg: { minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, marginHorizontal: space.sm, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glass: { borderRadius: radius.lg + 8, borderWidth: 6 },
  banner: { position: 'absolute', left: space.md, right: space.md, bottom: space.md, padding: space.sm, borderRadius: radius.md, borderWidth: 1 },
  panel: { marginHorizontal: space.sm, padding: space.sm, gap: space.sm, borderRadius: radius.lg, borderWidth: 1 },
  drawer: { borderTopLeftRadius: radius.lg + 4, borderTopRightRadius: radius.lg + 4, paddingTop: space.xs, paddingBottom: space.sm, gap: space.sm, paddingHorizontal: space.sm },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3 },
  more: { borderRadius: radius.lg - 4, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
});

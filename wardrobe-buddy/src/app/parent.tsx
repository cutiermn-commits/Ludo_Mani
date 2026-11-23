import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, TextInput } from 'react-native';

import { useApp } from '@/features/app/AppState';
import { ParentalGate } from '@/features/parent/ParentalGate';
import { CitySearch } from '@/features/weather/CitySearch';
import { aiKey } from '@/services/ai/keyStore';
import { Button, Card, Row, Screen, Section, T } from '@/ui/components';
import { useTheme } from '@/ui/useTheme';

/** Parent area. Everything here sits behind the gate (PRIVACY_SAFETY §2.5); the gate resets every visit. */
export default function Parent() {
  const { t, profile, updateProfile, deleteEverything, exportAll } = useApp();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const c = useTheme();
  const [hasKey, setHasKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  useEffect(() => {
    void aiKey.get().then((k) => setHasKey(!!k));
  }, []);

  if (!open) {
    return (
      <Screen>
        <ParentalGate onPass={() => setOpen(true)} />
      </Screen>
    );
  }

  const doExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const ok = await exportAll(t('parent.export'));
      if (!ok) setDone(t('parent.exportUnavailable'));
    } catch {
      setDone(t('parent.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Screen>
      <T variant="title">{t('parent.title')}</T>
      {done && (
        <Card alt>
          <T>{done}</T>
        </Card>
      )}

      <Section title={t('consent.title')}>
        <Card>
          <T>{t('consent.body')}</T>
          <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
            <T>{t('consent.switch')}</T>
            <Switch accessibilityLabel={t('consent.switch')} value={!!profile?.weatherConsent} onValueChange={(v) => updateProfile({ weatherConsent: v })} />
          </Row>
        </Card>
      </Section>

      {profile?.weatherConsent && (
        <Section title={t('parent.city')}>
          <CitySearch value={profile.city} onPick={(city) => updateProfile({ city })} consented />
        </Section>
      )}

      <Section title={t('ai.title')}>
        <Card>
          <T>{t('ai.body')}</T>
          <T variant="small" muted>
            {t('ai.sent')}
          </T>
          {hasKey ? (
            <>
              <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
                <T>{t('ai.switch')}</T>
                <Switch accessibilityLabel={t('ai.switch')} value={!!profile?.aiHelper} onValueChange={(v) => updateProfile({ aiHelper: v })} />
              </Row>
              <Button
                kind="secondary"
                label={t('ai.removeKey')}
                onPress={async () => {
                  await aiKey.clear();
                  await updateProfile({ aiHelper: false });
                  setHasKey(false);
                }}
              />
            </>
          ) : (
            <>
              <TextInput
                accessibilityLabel={t('ai.keyLabel')}
                placeholder={t('ai.keyLabel')}
                placeholderTextColor={c.textMuted}
                value={keyDraft}
                onChangeText={setKeyDraft}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={{ minHeight: 48, borderWidth: 1.5, borderColor: c.border, borderRadius: 12, paddingHorizontal: 12, color: c.text, backgroundColor: c.surface }}
              />
              <Button
                label={t('ai.saveKey')}
                disabled={keyDraft.trim().length < 20}
                onPress={async () => {
                  await aiKey.set(keyDraft);
                  setKeyDraft('');
                  setHasKey(true);
                  await updateProfile({ aiHelper: true });
                }}
              />
            </>
          )}
        </Card>
      </Section>

      <Section title={t('parent.data')}>
        <Card>
          <T>{t('parent.dataBody')}</T>
          <Button kind="secondary" label={exporting ? t('parent.exporting') : t('parent.export')} onPress={doExport} disabled={exporting} />
          <T variant="small" muted>
            {t('parent.exportNote')}
          </T>
          {!confirmDelete ? (
            <Button kind="danger" label={t('parent.deleteAll')} onPress={() => setConfirmDelete(true)} />
          ) : (
            <>
              <T>{t('parent.deleteConfirm')}</T>
              <Button
                kind="danger"
                label={t('parent.deleteYes')}
                onPress={async () => {
                  await deleteEverything();
                  router.replace('/onboarding');
                }}
              />
              <Button kind="secondary" label={t('common.cancel')} onPress={() => setConfirmDelete(false)} />
            </>
          )}
        </Card>
      </Section>

      <Section title={t('parent.about')}>
        <Card>
          <T>{t('parent.aboutBody')}</T>
          <T>{t('parent.privacyBody')}</T>
          <T variant="small" muted>
            {t('parent.attribution')}
          </T>
        </Card>
      </Section>
    </Screen>
  );
}

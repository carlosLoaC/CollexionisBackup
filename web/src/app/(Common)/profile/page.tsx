"use client";

import { SuggestionImageUploadField } from '@/components/forms/SuggestionImageUploadField';
import { brandFont } from '@/components/shell/brand-font';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/utils/utils';
import { profileApi } from '@collexionis/lib';
import { useCallback, useEffect, useMemo, useState } from 'react';

export default function ProfilePage() {
  const { user } = useAuth();
  const email = useMemo(() => user?.email || '', [user?.email]);
  const authUserId = useMemo(() => user?.id || '', [user?.id]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [achievementCount, setAchievementCount] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    username: '',
    avatarUrl: '',
    bio: '',
    countryCode: '',
    locale: '',
    timezone: '',
  });

  const [settingsForm, setSettingsForm] = useState({
    language: 'es',
    theme: 'DARK' as 'LIGHT' | 'DARK' | 'SYSTEM',
    notificationsEnabled: true,
  });

  const refresh = useCallback(async () => {
    if (!authUserId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setSuccess(null);

      const currentProfile = await profileApi.getProfileByAuthUserId(authUserId);
      setProfile(currentProfile);

      const profileAchievements = currentProfile?.id
        ? await profileApi.getProfileAchievements(currentProfile.id).catch(() => [])
        : [];
      setAchievementCount(Array.isArray(profileAchievements) ? profileAchievements.length : 0);

      setProfileForm({
        displayName: currentProfile?.displayName || '',
        username: currentProfile?.username || '',
        avatarUrl: currentProfile?.avatarUrl || '',
        bio: currentProfile?.bio || '',
        countryCode: currentProfile?.countryCode || '',
        locale: currentProfile?.locale || '',
        timezone: currentProfile?.timezone || '',
      });

      setSettingsForm({
        language: currentProfile?.userSettings?.language || 'es',
        theme: currentProfile?.userSettings?.theme || 'DARK',
        notificationsEnabled: currentProfile?.userSettings?.notificationsEnabled ?? true,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar perfil');
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [authUserId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const saveProfile = useCallback(async () => {
    if (!profile?.id) return;
    try {
      setSavingProfile(true);
      setError(null);
      setSuccess(null);

      await profileApi.updateProfile(profile.id, {
        displayName: profileForm.displayName || undefined,
        username: profileForm.username || undefined,
        avatarUrl: profileForm.avatarUrl || undefined,
        bio: profileForm.bio || undefined,
        countryCode: profileForm.countryCode || undefined,
        locale: profileForm.locale || undefined,
        timezone: profileForm.timezone || undefined,
      });

      setSuccess('Perfil actualizado correctamente');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar perfil');
    } finally {
      setSavingProfile(false);
    }
  }, [profile?.id, profileForm, refresh]);

  const saveSettings = useCallback(async () => {
    if (!profile?.id) return;
    try {
      setSavingSettings(true);
      setError(null);
      setSuccess(null);

      if (profile?.userSettings?.id) {
        await profileApi.updateProfileSettings(profile.id, settingsForm);
      } else {
        await profileApi.createProfileSettings(profile.id, settingsForm);
      }

      setSuccess('Preferencias actualizadas correctamente');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar preferencias');
    } finally {
      setSavingSettings(false);
    }
  }, [profile?.id, profile?.userSettings?.id, settingsForm, refresh]);

  const requestPasswordReset = useCallback(async () => {
    if (!email) return;
    try {
      setResetRequested(false);
      const res = await fetch('/api/auth/individual/auth/password/reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
        credentials: 'include',
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || 'No se pudo solicitar recuperación de contraseña');
      }
      setResetRequested(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al solicitar recuperación de contraseña');
    }
  }, [email]);

  const isInitialLoading = loading && !profile;
  const currentValues = useMemo(() => {
    const noDefinido = 'No definido';
    return {
      email: profile?.email || email || noDefinido,
      role: profile?.actor?.role || user?.role || noDefinido,
      status: profile?.actor?.status || noDefinido,
      displayName: profile?.displayName || user?.name || noDefinido,
      username: profile?.username || user?.username || noDefinido,
      avatarUrl: profile?.avatarUrl || noDefinido,
      bio: profile?.bio || noDefinido,
      countryCode: profile?.countryCode || noDefinido,
      locale: profile?.locale || noDefinido,
      timezone: profile?.timezone || noDefinido,
      language: profile?.userSettings?.language || noDefinido,
      theme: profile?.userSettings?.theme || noDefinido,
      notificationsEnabled: String(profile?.userSettings?.notificationsEnabled ?? true),
      levelXp: `${profile?.level ?? 1} / ${String(profile?.xp ?? 0)}`,
      reputationTrust: `${String(profile?.actor?.reputationScore ?? 0)} / ${profile?.actor?.trustLevel ?? 1}`,
      achievements: String(achievementCount),
    };
  }, [achievementCount, email, profile, user?.name, user?.role, user?.username]);

  return (
    <section className="space-y-6 pb-10">
      <div className="px-4 md:px-6">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Cuenta</p>
          <h2 className={cn(brandFont.className, 'mt-1 text-2xl font-semibold text-foreground truncate')}>Mi Perfil</h2>
          <p className="mt-1 text-sm text-muted-foreground">Panel profesional de identidad, preferencias y seguridad.</p>
        </div>
      </div>

      {error ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
          {success}
        </div>
      ) : null}

      {isInitialLoading ? (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[280px]">
          <BrandedLoader size="sm" />
        </div>
      ) : (
        <div className="px-4 md:px-6 rounded-lg border border-border/30 bg-background/10 divide-y divide-border/30">
          <details open className="p-4 md:p-5">
            <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">Cuenta</summary>
            <div className="mt-4 space-y-2">
              <ReadRow label="Email" value={currentValues.email} />
              <ReadRow label="Rol" value={currentValues.role} />
              <ReadRow label="Estado" value={currentValues.status} />
              <ReadRow label="Nivel / XP" value={currentValues.levelXp} />
              <ReadRow label="Reputación / Trust" value={currentValues.reputationTrust} />
              <ReadRow label="Logros" value={currentValues.achievements} />
              <div className="pt-2">
                <Button variant="outline" size="sm" onClick={requestPasswordReset} disabled={!email}>
                  Solicitar reset de contraseña
                </Button>
                {resetRequested ? <span className="ml-3 text-xs text-muted-foreground">Solicitud enviada a tu email.</span> : null}
              </div>
            </div>
          </details>

          <details open className="p-4 md:p-5">
            <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">Perfil</summary>
            <div className="mt-4 space-y-3">
              <ReadRow label="Display Name actual" value={currentValues.displayName} />
              <ReadRow label="Username actual" value={currentValues.username} />
              <ReadRow label="Avatar actual" value={currentValues.avatarUrl} />

              <SuggestionImageUploadField
                label="Avatar"
                value={profileForm.avatarUrl}
                onChange={(url) => setProfileForm((prev) => ({ ...prev, avatarUrl: url }))}
                scope="profileAvatarByAuthUser"
              />

              <Field label="Display Name" value={profileForm.displayName} onChange={(value) => setProfileForm((prev) => ({ ...prev, displayName: value }))} />
              <Field label="Username" value={profileForm.username} onChange={(value) => setProfileForm((prev) => ({ ...prev, username: value }))} />

              <div className="flex justify-end">
                <Button type="button" onClick={saveProfile} disabled={savingProfile}>
                  {savingProfile ? 'Guardando...' : 'Guardar perfil'}
                </Button>
              </div>
            </div>
          </details>

          <details open className="p-4 md:p-5">
            <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">Información personal</summary>
            <div className="mt-4 space-y-3">
              <ReadRow label="Bio actual" value={currentValues.bio} />
              <ReadRow label="País actual" value={currentValues.countryCode} />
              <ReadRow label="Locale actual" value={currentValues.locale} />
              <ReadRow label="Timezone actual" value={currentValues.timezone} />
              <ReadRow label="Idioma actual" value={currentValues.language} />
              <ReadRow label="Tema actual" value={currentValues.theme} />
              <ReadRow label="Notificaciones actuales" value={currentValues.notificationsEnabled} />

              <Field label="Bio" value={profileForm.bio} onChange={(value) => setProfileForm((prev) => ({ ...prev, bio: value }))} textarea />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field
                  label="País"
                  value={profileForm.countryCode}
                  onChange={(value) => setProfileForm((prev) => ({ ...prev, countryCode: value.toUpperCase() }))}
                  maxLength={2}
                />
                <Field label="Locale" value={profileForm.locale} onChange={(value) => setProfileForm((prev) => ({ ...prev, locale: value }))} />
              </div>
              <Field label="Timezone" value={profileForm.timezone} onChange={(value) => setProfileForm((prev) => ({ ...prev, timezone: value }))} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Idioma" value={settingsForm.language} onChange={(value) => setSettingsForm((prev) => ({ ...prev, language: value }))} />
                <div>
                  <label className="text-xs font-medium text-foreground">Tema</label>
                  <select
                    value={settingsForm.theme}
                    onChange={(e) => setSettingsForm((prev) => ({ ...prev, theme: e.target.value as 'LIGHT' | 'DARK' | 'SYSTEM' }))}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="LIGHT">LIGHT</option>
                    <option value="DARK">DARK</option>
                    <option value="SYSTEM">SYSTEM</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-border/30 bg-background/40 p-3">
                <span className="text-xs text-muted-foreground">Notificaciones</span>
                <input
                  type="checkbox"
                  checked={settingsForm.notificationsEnabled}
                  onChange={(e) => setSettingsForm((prev) => ({ ...prev, notificationsEnabled: e.target.checked }))}
                />
              </div>

              <div className="flex flex-wrap gap-2 justify-end">
                <Button type="button" onClick={saveProfile} disabled={savingProfile}>
                  {savingProfile ? 'Guardando perfil...' : 'Guardar perfil'}
                </Button>
                <Button type="button" onClick={saveSettings} disabled={savingSettings}>
                  {savingSettings ? 'Guardando preferencias...' : 'Guardar preferencias'}
                </Button>
              </div>
            </div>
          </details>
        </div>
      )}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  textarea = false,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  textarea?: boolean;
  maxLength?: number;
}) {
  if (textarea) {
    return (
      <div>
        <label className="text-xs font-medium text-foreground">{label}</label>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={maxLength}
          className="w-full min-h-[84px] rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
      </div>
    );
  }

  return (
    <div>
      <label className="text-xs font-medium text-foreground">{label}</label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} />
    </div>
  );
}

function ReadRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/30 bg-background/40 p-3 text-sm">
      <div className="text-muted-foreground">{label}</div>
      <div className="text-foreground mt-1 break-all">{value}</div>
    </div>
  );
}

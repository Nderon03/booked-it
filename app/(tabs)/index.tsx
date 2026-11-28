import React from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useShows, useReveals } from '@/lib/data';
import { Card, Disclaimer, Empty, H2, Label, Loading, P, Row } from '@/components/ui';
import { countdown, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type Show } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { c, space } from '@/theme/tokens';

export default function Shows() {
  const shows = useShows();
  const reveals = useReveals();
  const { profile } = useAuth();
  if (shows.isLoading) return <Loading />;
  const now = Date.now();
  const all = shows.data ?? [];
  const open = all.filter((s) => s.status === 'published' && Date.parse(s.locks_at) > now);
  const live = all.filter((s) => s.status === 'published' && Date.parse(s.locks_at) <= now);
  const done = all.filter((s) => s.status === 'settled').reverse().slice(0, 12);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(12), maxWidth: 640, width: '100%', alignSelf: 'center' }} refreshControl={<RefreshControl refreshing={shows.isRefetching} onRefresh={() => { shows.refetch(); }} tintColor={c.primary} />}>
      {open.length === 0 && live.length === 0 && done.length === 0 ? (
        <Empty title="No cards yet" body="The next Raw, SmackDown or PLE card will appear here as soon as matches are announced." />
      ) : null}
      {open.length ? <Section title="Open for picks">{open.map((s) => <ShowCard key={s.id} show={s} badge={`Locks in ${countdown(s.locks_at, now)}`} tone="primary" />)}</Section> : null}
      {live.length ? <Section title="Locked — waiting for results">{live.map((s) => <ShowCard key={s.id} show={s} badge="See how everyone picked" />)}</Section> : null}
      {done.length ? (
        <Section title="Results">
          {done.map((s) => {
            const hidden = profile?.spoiler_free && !reveals.data?.has(s.id);
            return <ShowCard key={s.id} show={s} badge={hidden ? 'Results hidden — tap to reveal' : 'Results in'} />;
          })}
        </Section>
      ) : null}
      <Disclaimer />
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space(3) }}>
      <H2>{title}</H2>
      {children}
    </View>
  );
}

function ShowCard({ show, badge, tone }: { show: Show; badge: string; tone?: 'primary' }) {
  const taped = !!show.taping_starts_at && show.taping_starts_at < show.starts_at;
  return (
    <Card tone={tone} onPress={() => router.push(`/show/${show.id}`)}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Label color={show.kind === 'ple' ? c.lock : c.muted}>{SHOW_KIND_LABEL[show.kind]}</Label>
        {taped ? <Label color={c.lock}>Taped — closes early</Label> : null}
      </Row>
      <H2>{show.title}</H2>
      <P muted>{when(show.starts_at)}</P>
      <P style={{ color: tone ? c.primary : c.text }}>{badge}</P>
    </Card>
  );
}

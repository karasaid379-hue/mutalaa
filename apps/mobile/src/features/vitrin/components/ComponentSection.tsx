import { useState } from 'react';
import { View } from 'react-native';

import {
  BookmarkIcon,
  Button,
  EmptyState,
  IconButton,
  SearchIcon,
  Skeleton,
  Snackbar,
  ThemedText,
} from '@/lib/ui';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/lib/ui/reusables/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/lib/ui/reusables/popover';
import { Progress } from '@/lib/ui/reusables/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  type Option,
} from '@/lib/ui/reusables/select';
import { Switch } from '@/lib/ui/reusables/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/lib/ui/reusables/tabs';
import { Text } from '@/lib/ui/reusables/text';
import { ToggleGroup, ToggleGroupItem } from '@/lib/ui/reusables/toggle-group';

import { texts } from '../texts';
import { Section, Target } from './parts';

const t = texts.bilesen;

export function ComponentSection({ targets }: { targets: boolean }) {
  const [tab, setTab] = useState('meal');
  const [view, setView] = useState<string | undefined>('sayfa');
  const [layout, setLayout] = useState<Option>();
  const [checked, setChecked] = useState(false);
  const [progress, setProgress] = useState(40);
  const [deleted, setDeleted] = useState(false);
  const [deletions, setDeletions] = useState(0);

  return (
    <Section title={texts.bolum.bilesenler}>
      <View className="flex-row flex-wrap gap-2">
        <Target show={targets}>
          <Button label={t.varsayilan} variant="default" onPress={() => {}} />
        </Target>
        <Target show={targets}>
          <Button
            label={t.yikici}
            variant="destructive"
            onPress={() => {
              setDeleted(true);
              setDeletions((count) => count + 1);
            }}
          />
        </Target>
        <Target show={targets}>
          <Button label={t.cerceveli} onPress={() => {}} />
        </Target>
        <Target show={targets}>
          <Button label={t.ikincil} variant="secondary" onPress={() => {}} />
        </Target>
        <Target show={targets}>
          <Button label={t.hayalet} variant="ghost" onPress={() => {}} />
        </Target>
        <Target show={targets}>
          <Button label={t.baglanti} variant="link" onPress={() => {}} />
        </Target>
        <Target show={targets}>
          <Button label={t.devreDisi} testID="devre-disi" disabled onPress={() => {}} />
        </Target>
        <Target show={targets}>
          <IconButton icon={BookmarkIcon} label={t.yerImi} onPress={() => {}} />
        </Target>
      </View>

      <Dialog>
        <Target show={targets} stretch>
          <DialogTrigger asChild>
            <Button testID="pencere-ac" label={t.pencereAc} />
          </DialogTrigger>
        </Target>
        <DialogContent testID="pencere">
          <DialogHeader>
            <DialogTitle>{t.pencereBaslik}</DialogTitle>
            <DialogDescription>{t.pencereAciklama}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button testID="pencere-tamam" label={t.tamam} variant="default" />
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Popover>
        <Target show={targets} stretch>
          <PopoverTrigger asChild>
            <Button testID="bilgi-ac" label={t.bilgiAc} />
          </PopoverTrigger>
        </Target>
        <PopoverContent testID="bilgi">
          <ThemedText rol="aciklama">{t.bilgi}</ThemedText>
        </PopoverContent>
      </Popover>

      <Tabs value={tab} onValueChange={setTab}>
        <Target show={targets} stretch>
          <TabsList>
            <TabsTrigger testID="sekme-meal" value="meal">
              <Text>{t.meal}</Text>
            </TabsTrigger>
            <TabsTrigger testID="sekme-tefsir" value="tefsir">
              <Text>{t.tefsir}</Text>
            </TabsTrigger>
          </TabsList>
        </Target>
        <TabsContent value="meal">
          <ThemedText rol="aciklama">{t.mealIcerik}</ThemedText>
        </TabsContent>
        <TabsContent value="tefsir">
          <ThemedText rol="aciklama">{t.tefsirIcerik}</ThemedText>
        </TabsContent>
      </Tabs>

      <Target show={targets}>
        <ToggleGroup type="single" variant="outline" value={view} onValueChange={setView}>
          <ToggleGroupItem testID="gorunum-sayfa" value="sayfa" isFirst>
            <Text>{t.sayfaGorunumu}</Text>
          </ToggleGroupItem>
          <ToggleGroupItem testID="gorunum-liste" value="liste" isLast>
            <Text>{t.ayetGorunumu}</Text>
          </ToggleGroupItem>
        </ToggleGroup>
      </Target>

      <View className="gap-1">
        <ThemedText rol="dipnot" ton="metinIkincil">
          {t.duzen}
        </ThemedText>
        <Select value={layout} onValueChange={setLayout}>
          <Target show={targets} stretch>
            <SelectTrigger testID="duzen-ac" accessibilityLabel={t.duzen} placeholder={t.secin} />
          </Target>
          <SelectContent testID="duzen-listesi">
            <SelectItem testID="duzen-sayfa" value="sayfa" label={t.sayfaGorunumu} />
            <SelectItem testID="duzen-liste" value="liste" label={t.ayetGorunumu} />
          </SelectContent>
        </Select>
      </View>

      <View className="flex-row items-center justify-between">
        <ThemedText rol="aciklama" className="flex-1">
          {t.anahtar}
        </ThemedText>
        <Target show={targets}>
          <Switch
            testID="anahtar"
            accessibilityLabel={t.anahtar}
            checked={checked}
            onCheckedChange={setChecked}
          />
        </Target>
      </View>

      <Progress testID="ilerleme" accessibilityLabel={t.ilerleme} value={progress} />
      <View className="flex-row gap-2">
        <Target show={targets}>
          <Button label={t.azalt} onPress={() => setProgress((value) => Math.max(0, value - 20))} />
        </Target>
        <Target show={targets}>
          <Button
            label={t.artir}
            onPress={() => setProgress((value) => Math.min(100, value + 20))}
          />
        </Target>
      </View>

      <EmptyState icon={SearchIcon} title={t.bosBaslik} description={t.bosAciklama} />

      <View className="gap-2">
        <Skeleton testID="iskelet" height={20} width="60%" />
        <Skeleton height={16} />
        <Skeleton height={16} width="80%" />
      </View>

      {deleted ? (
        <Snackbar
          testID="bildirim"
          message={t.silindi}
          eventId={deletions}
          onUndo={() => setDeleted(false)}
        />
      ) : null}
    </Section>
  );
}

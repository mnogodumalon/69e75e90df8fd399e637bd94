import { useDashboardData } from '@/hooks/useDashboardData';
import type { AllgemeineEingabe } from '@/types/app';
import { LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { AllgemeineEingabeDialog } from '@/components/dialogs/AllgemeineEingabeDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StatCard } from '@/components/StatCard';
import { useState, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  IconAlertCircle, IconTool, IconRefresh, IconCheck,
  IconPlus, IconPencil, IconTrash, IconSearch, IconNotes,
  IconTag, IconCalendar, IconAlertTriangle, IconCircleDot,
} from '@tabler/icons-react';

const APPGROUP_ID = '69e75e90df8fd399e637bd94';
const REPAIR_ENDPOINT = '/claude/build/repair';

const KATEGORIE_OPTIONS = LOOKUP_OPTIONS['allgemeine_eingabe']?.['kategorie'] ?? [];

const KATEGORIE_CONFIG: Record<string, { color: string; bg: string; icon: React.ReactNode }> = {
  allgemein: {
    color: 'text-sky-600',
    bg: 'bg-sky-50 border-sky-200',
    icon: <IconCircleDot size={14} className="text-sky-500 shrink-0" />,
  },
  wichtig: {
    color: 'text-rose-600',
    bg: 'bg-rose-50 border-rose-200',
    icon: <IconAlertTriangle size={14} className="text-rose-500 shrink-0" />,
  },
  sonstiges: {
    color: 'text-violet-600',
    bg: 'bg-violet-50 border-violet-200',
    icon: <IconTag size={14} className="text-violet-500 shrink-0" />,
  },
};

function getKatConfig(key?: string) {
  return KATEGORIE_CONFIG[key ?? ''] ?? {
    color: 'text-muted-foreground',
    bg: 'bg-muted border-border',
    icon: <IconTag size={14} className="text-muted-foreground shrink-0" />,
  };
}

export default function DashboardOverview() {
  const { allgemeineEingabe, loading, error, fetchAll } = useDashboardData();

  const [search, setSearch] = useState('');
  const [filterKat, setFilterKat] = useState<string>('alle');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<AllgemeineEingabe | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AllgemeineEingabe | null>(null);

  const filtered = useMemo(() => {
    const s = search.toLowerCase();
    return allgemeineEingabe.filter(r => {
      const matchesKat = filterKat === 'alle' || r.fields.kategorie?.key === filterKat;
      const matchesSearch = !s || [
        r.fields.titel,
        r.fields.beschreibung,
        r.fields.anmerkungen,
        r.fields.kategorie?.label,
      ].some(v => v?.toLowerCase().includes(s));
      return matchesKat && matchesSearch;
    });
  }, [allgemeineEingabe, search, filterKat]);

  const grouped = useMemo(() => {
    const groups: Record<string, AllgemeineEingabe[]> = {};
    for (const r of filtered) {
      const key = r.fields.kategorie?.key ?? 'ohne';
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    }
    // Sort groups: wichtig first, then allgemein, then sonstiges, then ohne
    const order = ['wichtig', 'allgemein', 'sonstiges', 'ohne'];
    return Object.entries(groups).sort(([a], [b]) => {
      const ai = order.indexOf(a), bi = order.indexOf(b);
      return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
    });
  }, [filtered]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of allgemeineEingabe) {
      const k = r.fields.kategorie?.key ?? 'ohne';
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [allgemeineEingabe]);

  const handleCreate = async (fields: AllgemeineEingabe['fields']) => {
    await LivingAppsService.createAllgemeineEingabeEntry(fields);
    fetchAll();
  };

  const handleEdit = async (fields: AllgemeineEingabe['fields']) => {
    if (!editRecord) return;
    await LivingAppsService.updateAllgemeineEingabeEntry(editRecord.record_id, fields);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await LivingAppsService.deleteAllgemeineEingabeEntry(deleteTarget.record_id);
    setDeleteTarget(null);
    fetchAll();
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  const wichtigCount = counts['wichtig'] ?? 0;
  const allgemeinCount = counts['allgemein'] ?? 0;

  return (
    <div className="space-y-6">
      {/* Header + Action */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Allgemeine Erfassung</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {allgemeineEingabe.length} {allgemeineEingabe.length === 1 ? 'Eintrag' : 'Einträge'} gesamt
          </p>
        </div>
        <Button onClick={() => { setEditRecord(null); setDialogOpen(true); }} className="shrink-0">
          <IconPlus size={16} className="mr-1.5" />
          Neuer Eintrag
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Gesamt"
          value={String(allgemeineEingabe.length)}
          description="Alle Einträge"
          icon={<IconNotes size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Wichtig"
          value={String(wichtigCount)}
          description="Markiert als wichtig"
          icon={<IconAlertTriangle size={18} className="text-rose-500" />}
        />
        <StatCard
          title="Allgemein"
          value={String(allgemeinCount)}
          description="Allgemeine Einträge"
          icon={<IconCircleDot size={18} className="text-sky-500" />}
        />
        <StatCard
          title="Sonstiges"
          value={String(counts['sonstiges'] ?? 0)}
          description="Sonstige Einträge"
          icon={<IconTag size={18} className="text-violet-500" />}
        />
      </div>

      {/* Search + Filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Suchen..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          <button
            onClick={() => setFilterKat('alle')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
              filterKat === 'alle'
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-background text-muted-foreground border-border hover:border-primary/40'
            }`}
          >
            Alle ({allgemeineEingabe.length})
          </button>
          {KATEGORIE_OPTIONS.map(opt => {
            const cfg = getKatConfig(opt.key);
            return (
              <button
                key={opt.key}
                onClick={() => setFilterKat(filterKat === opt.key ? 'alle' : opt.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border flex items-center gap-1 ${
                  filterKat === opt.key
                    ? 'bg-primary text-primary-foreground border-primary'
                    : `${cfg.bg} ${cfg.color} hover:opacity-80`
                }`}
              >
                {cfg.icon}
                {opt.label} ({counts[opt.key] ?? 0})
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Cards */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
          <IconNotes size={48} className="text-muted-foreground/30" stroke={1.5} />
          <p className="text-muted-foreground text-sm">
            {search || filterKat !== 'alle'
              ? 'Keine Einträge gefunden. Filter anpassen?'
              : 'Noch keine Einträge vorhanden. Erstelle den ersten Eintrag!'}
          </p>
          {!search && filterKat === 'alle' && (
            <Button variant="outline" size="sm" onClick={() => { setEditRecord(null); setDialogOpen(true); }}>
              <IconPlus size={14} className="mr-1" />
              Ersten Eintrag erstellen
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([katKey, records]) => {
            const cfg = getKatConfig(katKey);
            const katLabel = KATEGORIE_OPTIONS.find(o => o.key === katKey)?.label ?? 'Ohne Kategorie';
            return (
              <div key={katKey}>
                <div className="flex items-center gap-2 mb-3">
                  {cfg.icon}
                  <span className={`text-sm font-semibold ${cfg.color}`}>{katLabel}</span>
                  <Badge variant="secondary" className="text-xs">{records.length}</Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {records.map(r => (
                    <EntryCard
                      key={r.record_id}
                      record={r}
                      onEdit={() => { setEditRecord(r); setDialogOpen(true); }}
                      onDelete={() => setDeleteTarget(r)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dialogs */}
      <AllgemeineEingabeDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditRecord(null); }}
        onSubmit={editRecord ? handleEdit : handleCreate}
        defaultValues={editRecord?.fields}
        enablePhotoScan={AI_PHOTO_SCAN['AllgemeineEingabe']}
        enablePhotoLocation={AI_PHOTO_LOCATION['AllgemeineEingabe']}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Eintrag löschen"
        description={`Möchtest du "${deleteTarget?.fields.titel ?? 'diesen Eintrag'}" wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function EntryCard({
  record,
  onEdit,
  onDelete,
}: {
  record: AllgemeineEingabe;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const cfg = getKatConfig(record.fields.kategorie?.key);

  return (
    <div className={`rounded-2xl border bg-card overflow-hidden shadow-sm hover:shadow-md transition-shadow`}>
      {/* Category stripe */}
      <div className={`h-1 w-full ${
        record.fields.kategorie?.key === 'wichtig' ? 'bg-rose-400' :
        record.fields.kategorie?.key === 'allgemein' ? 'bg-sky-400' :
        record.fields.kategorie?.key === 'sonstiges' ? 'bg-violet-400' :
        'bg-border'
      }`} />

      <div className="p-4">
        {/* Title + actions */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="font-semibold text-foreground text-sm leading-snug min-w-0 truncate">
            {record.fields.titel || 'Ohne Titel'}
          </h3>
          <div className="flex gap-0.5 shrink-0">
            <button
              onClick={onEdit}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              title="Bearbeiten"
            >
              <IconPencil size={14} />
            </button>
            <button
              onClick={onDelete}
              className="p-1.5 rounded-lg hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
              title="Löschen"
            >
              <IconTrash size={14} />
            </button>
          </div>
        </div>

        {/* Beschreibung */}
        {record.fields.beschreibung && (
          <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
            {record.fields.beschreibung}
          </p>
        )}

        {/* Anmerkungen */}
        {record.fields.anmerkungen && (
          <div className="bg-muted/50 rounded-lg p-2 mb-3">
            <p className="text-xs text-muted-foreground line-clamp-2 italic">
              {record.fields.anmerkungen}
            </p>
          </div>
        )}

        {/* Footer: date + category */}
        <div className="flex items-center justify-between gap-2 mt-2">
          {record.fields.datum ? (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <IconCalendar size={12} className="shrink-0" />
              <span>{formatDate(record.fields.datum)}</span>
            </div>
          ) : <span />}
          {record.fields.kategorie && (
            <span className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color}`}>
              {cfg.icon}
              {record.fields.kategorie.label}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <Skeleton className="h-10 rounded-xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          if (content.startsWith('[DONE]')) { setRepairDone(true); setRepairing(false); }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) setRepairFailed(true);
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte lade die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktiere den Support.</p>}
    </div>
  );
}
